// Native iOS Speech Recognition (dictation) and AVSpeechSynthesizer (read aloud & local voice previews).

import AVFoundation
import Foundation
import Speech

@MainActor
final class VoiceController: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    @Published var isRecording: Bool = false
    @Published var isSpeaking: Bool = false
    @Published var transcript: String = ""
    @Published var statusMessage: String = ""

    private let synthesizer = AVSpeechSynthesizer()
    private var audioEngine: AVAudioEngine?
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?

    override init() {
        super.init()
        synthesizer.delegate = self
    }

    static func localVoices() -> [AVSpeechSynthesisVoice] {
        AVSpeechSynthesisVoice.speechVoices()
            .sorted { ($0.language, $0.name) < ($1.language, $1.name) }
    }

    func speak(_ text: String, voiceName: String? = nil, language: AppLanguage) {
        stopSpeaking()
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        let utterance = AVSpeechUtterance(string: trimmed)
        let voices = Self.localVoices()
        if let voiceName, !voiceName.isEmpty,
           let matched = voices.first(where: { $0.name == voiceName || $0.identifier == voiceName }) {
            utterance.voice = matched
        } else {
            let preferredPrefix = language == .nl ? "nl" : "en"
            utterance.voice = voices.first { $0.language.lowercased().hasPrefix(preferredPrefix) }
                ?? AVSpeechSynthesisVoice(language: language == .nl ? "nl-NL" : "en-US")
        }
        isSpeaking = true
        synthesizer.speak(utterance)
    }

    func stopSpeaking() {
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }
        isSpeaking = false
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in self.isSpeaking = false }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in self.isSpeaking = false }
    }

    func startDictation(language: AppLanguage, l: L10n) async {
        stopDictation()
        statusMessage = ""

        let speechAuth = await withCheckedContinuation { cont in
            SFSpeechRecognizer.requestAuthorization { status in
                cont.resume(returning: status)
            }
        }
        guard speechAuth == .authorized else {
            statusMessage = l.t("Spraakherkenning heeft toestemming nodig in iOS-instellingen.", "Speech recognition needs permission in iOS Settings.")
            return
        }

        let micAllowed: Bool = await withCheckedContinuation { cont in
            AVAudioApplication.requestRecordPermission { granted in
                cont.resume(returning: granted)
            }
        }
        guard micAllowed else {
            statusMessage = l.t("Microfoon heeft toestemming nodig in iOS-instellingen.", "Microphone needs permission in iOS Settings.")
            return
        }

        let locale = Locale(identifier: language == .nl ? "nl-NL" : "en-US")
        guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.isAvailable else {
            statusMessage = l.t("Spraakherkenning is nu niet beschikbaar.", "Speech recognition is currently unavailable.")
            return
        }

        do {
            let audioSession = AVAudioSession.sharedInstance()
            try audioSession.setCategory(.record, mode: .measurement, options: .duckOthers)
            try audioSession.setActive(true, options: .notifyOthersOnDeactivation)

            let engine = AVAudioEngine()
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults = true

            let inputNode = engine.inputNode
            let format = inputNode.outputFormat(forBus: 0)
            inputNode.removeTap(onBus: 0)
            inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                request.append(buffer)
            }

            engine.prepare()
            try engine.start()

            audioEngine = engine
            recognitionRequest = request
            isRecording = true
            statusMessage = l.t("Ik luister...", "Listening...")

            let prefix = transcript.trimmingCharacters(in: .whitespacesAndNewlines)
            recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
                Task { @MainActor in
                    guard let self else { return }
                    if let result {
                        let spoken = result.bestTranscription.formattedString
                        self.transcript = prefix.isEmpty ? spoken : "\(prefix) \(spoken)"
                    }
                    if error != nil || (result?.isFinal == true) {
                        self.stopDictation()
                    }
                }
            }
        } catch {
            stopDictation()
            statusMessage = l.t("Opnemen mislukt: \(error.localizedDescription)", "Recording failed: \(error.localizedDescription)")
        }
    }

    func stopDictation() {
        audioEngine?.stop()
        audioEngine?.inputNode.removeTap(onBus: 0)
        recognitionRequest?.endAudio()
        recognitionTask?.cancel()
        audioEngine = nil
        recognitionRequest = nil
        recognitionTask = nil
        isRecording = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
