// Full-parity conversation detail view: streaming, Markdown code blocks, grouped steps, per-chat model picker,
// @mentions, voice dictation & read-aloud, Vault references, threads/rooms management, attachments & approval cards.

import PhotosUI
import SwiftUI
import UIKit
import UniformTypeIdentifiers

struct ChatDetailView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss
    let chatId: String

    @State private var draft: String = ""
    @State private var pendingFiles: [TalthoFile] = []
    @State private var uploading: Bool = false
    @State private var selectedPhoto: PhotosPickerItem?
    @State private var showDocPicker: Bool = false
    @State private var sending: Bool = false

    @State private var showModelSheet: Bool = false
    @State private var showMediaSheet: Bool = false
    @State private var showEditRoom: Bool = false
    @State private var showEditAgent: Bool = false
    @State private var confirmDeleteThread: Bool = false
    @State private var previewFile: TalthoFile?
    @State private var highlightedMessageId: String?

    @StateObject private var voice = VoiceController()

    private var l: L10n { store.l10n }
    private var chat: Chat? { store.chat(for: chatId) }
    private var messages: [ChatMessage] { store.messagesByChat[chatId] ?? [] }
    private var chatQuestions: [Question] { store.questions(for: chatId) }
    private var isWorking: Bool { store.isWorking(chatId: chatId) }
    private var primaryAgent: Agent? { chat?.members.first.flatMap { store.agent(for: $0) } }
    private var isMuted: Bool { store.pushState.muted.contains(chatId) }

    private var chatBgColor: Color {
        TalthoPalette.chatBackground(for: store.settings.preferences.chat_background)
    }

    var body: some View {
        VStack(spacing: 0) {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 12) {
                        if store.hasMoreByChat[chatId] == true, let oldest = messages.first?.seq {
                            Button {
                                Task { await store.loadMessages(chatId: chatId, before: oldest) }
                            } label: {
                                Text(l.t("Oudere berichten laden", "Load older messages"))
                                    .font(.footnote.weight(.medium))
                                    .foregroundStyle(TalthoPalette.copper)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 8)
                            }
                        }

                        if messages.isEmpty && !isWorking, let chat {
                            emptyChatHint(for: chat)
                        }

                        ForEach(Array(messages.enumerated()), id: \.element.id) { idx, message in
                            let showDay = idx == 0 || !TalthoFormat.sameDay(messages[idx - 1].at, message.at)
                            if showDay && message.at > 0 {
                                Text(TalthoFormat.dayName(message.at, l: l))
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(TalthoPalette.faint)
                                    .frame(maxWidth: .infinity)
                                    .padding(.top, idx == 0 ? 2 : 10)
                            }
                            MessageBubble(
                                message: message,
                                highlighted: highlightedMessageId == message.id,
                                onTapFile: { file in previewFile = file }
                            )
                            .id(message.id)
                        }

                        if !store.isViewer {
                            ForEach(chatQuestions) { question in
                                QuestionCard(question: question)
                            }
                        }

                        if isWorking {
                            HStack(spacing: 8) {
                                ProgressView().controlSize(.small)
                                Text(l.t("Agent is bezig...", "Agent is working..."))
                                    .font(.footnote)
                                    .foregroundStyle(TalthoPalette.soft)
                            }
                            .padding(.horizontal, 4)
                            .id("working-indicator")
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 16)
                }
                .background(chatBgColor)
                .onChange(of: messages.count) { _, _ in
                    if highlightedMessageId == nil {
                        scrollToBottom(proxy)
                    }
                }
                .onChange(of: messages.last?.parts.count) { _, _ in
                    if highlightedMessageId == nil {
                        scrollToBottom(proxy)
                    }
                }
                .onChange(of: chatQuestions.count) { _, _ in
                    scrollToBottom(proxy)
                }
                .task(id: store.jumpTargetMessageId) {
                    guard let target = store.jumpTargetMessageId else { return }
                    await jumpToTargetMessage(target, proxy: proxy)
                }
            }

            Divider().overlay(TalthoPalette.line)

            if store.isViewer {
                Text(l.t("Alleen lezen", "Read only"))
                    .font(.footnote)
                    .foregroundStyle(TalthoPalette.faint)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 12)
                    .background(TalthoPalette.side)
            } else {
                composer
            }
        }
        .background(chatBgColor.ignoresSafeArea())
        .navigationTitle(chat.map { store.chatTitle($0) } ?? "Taltho")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                if let chat, !store.isMember {
                    if chat.kind == .direct {
                        Button {
                            Task {
                                if let thread = await store.createThread(from: chat) {
                                    store.jumpToChat(thread.id)
                                }
                            }
                        } label: {
                            Image(systemName: "bubble.left.and.text.bubble.right")
                        }
                        .accessibilityLabel(l.t("Nieuwe thread", "New thread"))

                        if primaryAgent != nil {
                            Button {
                                showEditAgent = true
                            } label: {
                                Image(systemName: "slider.horizontal.3")
                            }
                            .accessibilityLabel(l.t("Agent aanpassen", "Edit agent"))
                        }
                    } else if chat.kind == .room {
                        Button {
                            showEditRoom = true
                        } label: {
                            Image(systemName: "slider.horizontal.3")
                        }
                        .accessibilityLabel(l.t("Kanaal aanpassen", "Edit channel"))
                    } else if chat.kind == .thread {
                        Button {
                            var updated = chat
                            updated.archived.toggle()
                            Task {
                                if await store.saveChat(updated) != nil {
                                    store.showToast(updated.archived ? l.t("Thread gearchiveerd", "Thread archived") : l.t("Thread teruggezet", "Thread restored"))
                                    if updated.archived { dismiss() }
                                }
                            }
                        } label: {
                            Image(systemName: chat.archived ? "arrow.uturn.backward" : "archivebox")
                        }
                        .accessibilityLabel(chat.archived ? l.t("Terugzetten", "Restore") : l.t("Archiveren", "Archive"))

                        Button(role: .destructive) {
                            confirmDeleteThread = true
                        } label: {
                            Image(systemName: "trash")
                        }
                        .accessibilityLabel(l.t("Verwijder thread", "Delete thread"))
                    }
                }

                if store.pushState.subscribed {
                    Button {
                        Task { await store.toggleMuteChat(chatId) }
                    } label: {
                        Image(systemName: isMuted ? "bell.slash.fill" : "bell")
                    }
                }
            }
        }
        .task {
            await store.openChat(chatId)
        }
        .onDisappear {
            voice.stopDictation()
            voice.stopSpeaking()
            Task { await store.closeChat(chatId) }
        }
        .sheet(isPresented: $showModelSheet) {
            if let chat, let agent = primaryAgent {
                ChatModelSheet(chat: chat, agent: agent)
            }
        }
        .sheet(isPresented: $showMediaSheet) {
            ChatMediaSheet(
                chat: chat,
                primaryAgent: primaryAgent,
                latestReplyText: latestAgentReplyText,
                voice: voice,
                onInsertDraft: { text in
                    if draft.isEmpty { draft = text }
                    else { draft += (draft.hasSuffix(" ") ? "" : " ") + text }
                }
            )
        }
        .sheet(isPresented: $showEditRoom) {
            if let chat {
                RoomEditorView(existing: chat, onSaved: { _ in showEditRoom = false }, onDeleted: { dismiss() })
            }
        }
        .sheet(isPresented: $showEditAgent) {
            if let agent = primaryAgent {
                NavigationStack {
                    AgentEditorView(existing: agent, onSaved: { _ in showEditAgent = false }, onDeleted: { dismiss() })
                }
            }
        }
        .sheet(item: $previewFile) { file in
            FilePreviewSheet(file: file)
        }
        .confirmationDialog(
            l.t("Thread definitief verwijderen?", "Delete this thread permanently?"),
            isPresented: $confirmDeleteThread,
            titleVisibility: .visible
        ) {
            Button(l.t("Verwijderen", "Delete"), role: .destructive) {
                Task {
                    if await store.deleteChat(chatId) { dismiss() }
                }
            }
            Button(l.t("Annuleer", "Cancel"), role: .cancel) {}
        }
        .onChange(of: selectedPhoto) { _, item in
            guard let item else { return }
            Task {
                uploading = true
                defer { uploading = false; selectedPhoto = nil }
                if let data = try? await item.loadTransferable(type: Data.self) {
                    let ext = item.supportedContentTypes.first?.preferredFilenameExtension ?? "jpg"
                    let name = "photo-\(Int(Date().timeIntervalSince1970)).\(ext)"
                    await handleUpload(name: name, data: data)
                }
            }
        }
        .fileImporter(isPresented: $showDocPicker, allowedContentTypes: [.item]) { result in
            guard case .success(let url) = result else { return }
            Task {
                uploading = true
                defer { uploading = false }
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                if let data = try? Data(contentsOf: url) {
                    await handleUpload(name: url.lastPathComponent, data: data)
                }
            }
        }
    }

    private func handleUpload(name: String, data: Data) async {
        let limit = store.maxUploadMB
        if !(store.isMember && limit == 0) && UInt64(data.count) > limit * 1_048_576 {
            store.showToast(l.t("\(name): te groot, het maximum is \(limit) MB", "\(name): too large, the limit is \(limit) MB"), isError: true)
            return
        }
        do {
            let uploaded = try await store.uploadAttachment(fileName: name, data: data, chatId: chatId)
            pendingFiles.append(uploaded)
        } catch let err as TalthoError {
            store.showToast(err.localized(l), isError: true)
        } catch {
            store.showToast(error.localizedDescription, isError: true)
        }
    }

    private var latestAgentReplyText: String {
        messages.reversed().first {
            if case .agent = $0.author { return !$0.plainText.isEmpty }
            return false
        }?.plainText ?? ""
    }

    private func emptyChatHint(for chat: Chat) -> some View {
        VStack(spacing: 12) {
            if let agent = primaryAgent {
                AgentFaceView(agent: agent, size: 52)
            }
            Text(chat.kind == .room
                 ? l.t("Zet @ en een naam in je bericht om iemand aan te spreken. Zonder naam antwoordt de eerste agent.",
                       "Put @ and a name in your message to call someone. Without a name the first agent answers.")
                 : (chat.kind == .thread
                    ? l.t("Dit is een losse thread voor één onderwerp, apart van je hoofdgesprek.",
                          "This is a separate thread for one topic, apart from your main chat.")
                    : l.t("Stel een vraag of geef een opdracht.",
                          "Ask a question or give it something to do.")))
            .font(.subheadline)
            .foregroundStyle(TalthoPalette.soft)
            .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 32)
        .padding(.horizontal, 16)
    }

    private func scrollToBottom(_ proxy: ScrollViewProxy) {
        if let lastId = messages.last?.id {
            withAnimation(.easeOut(duration: 0.2)) {
                proxy.scrollTo(lastId, anchor: .bottom)
            }
        }
    }

    private func jumpToTargetMessage(_ targetId: String, proxy: ScrollViewProxy) async {
        store.jumpTargetMessageId = nil
        for _ in 0..<25 {
            if messages.contains(where: { $0.id == targetId }) { break }
            guard store.hasMoreByChat[chatId] == true, let oldest = messages.first?.seq else { break }
            await store.loadMessages(chatId: chatId, before: oldest)
        }
        if messages.contains(where: { $0.id == targetId }) {
            highlightedMessageId = targetId
            withAnimation { proxy.scrollTo(targetId, anchor: .center) }
            try? await Task.sleep(nanoseconds: 2_500_000_000)
            if highlightedMessageId == targetId { highlightedMessageId = nil }
        } else {
            store.showToast(l.t("Dit bericht staat te ver terug.", "This message is too far back."), isError: true)
        }
    }

    // MARK: - Mention Autocomplete

    private var mentionCandidates: [Agent] {
        guard let chat, chat.kind == .room else { return [] }
        guard let atIdx = draft.lastIndex(of: "@") else { return [] }
        if atIdx > draft.startIndex {
            let prev = draft[draft.index(before: atIdx)]
            if prev.isLetter || prev.isNumber { return [] }
        }
        let query = String(draft[draft.index(after: atIdx)...])
        if query.contains(where: \.isWhitespace) { return [] }
        let clean = TalthoHelpers.handle(query)
        return chat.members
            .compactMap { store.agent(for: $0) }
            .filter { clean.isEmpty || $0.handle.hasPrefix(clean) }
    }

    private func applyMention(_ handle: String) {
        guard let atIdx = draft.lastIndex(of: "@") else { return }
        draft = String(draft[..<atIdx]) + "@\(handle) "
    }

    // MARK: - Per-chat Model Button Label

    private var modelButtonLabel: String {
        guard let agent = primaryAgent, let chat else { return "" }
        let brain = store.brain(for: agent.brain)
        var merged = agent.options
        for (k, v) in chat.options { merged[k] = v }

        func pickName(_ category: String) -> String? {
            guard let setting = brain?.settings.first(where: { $0.category == category }) else { return nil }
            let val = (merged[setting.id] ?? setting.value).stringValue ?? ""
            guard !val.isEmpty else { return nil }
            return setting.choices.first(where: { $0.value == val })?.name ?? val
        }
        let parts = [pickName("model"), pickName("thought_level")].compactMap { $0 }
        if !parts.isEmpty { return parts.joined(separator: ", ") }
        if let name = brain?.name, !name.isEmpty { return name }
        return agent.brain.isEmpty ? l.t("Kies een AI", "Choose an AI") : agent.brain
    }

    // MARK: - Composer

    private var composer: some View {
        VStack(alignment: .leading, spacing: 8) {
            if !mentionCandidates.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        Button {
                            applyMention(l.lang == .nl ? "iedereen" : "everyone")
                        } label: {
                            Text(l.lang == .nl ? "@iedereen" : "@everyone")
                                .font(.caption.weight(.semibold))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(TalthoPalette.copper.opacity(0.2))
                                .foregroundStyle(TalthoPalette.copper)
                                .clipShape(Capsule())
                        }
                        ForEach(mentionCandidates) { agent in
                            Button {
                                applyMention(agent.handle)
                            } label: {
                                HStack(spacing: 8) {
                                    AgentFaceView(agent: agent, size: 18)
                                    Text("@\(agent.handle)")
                                        .font(.caption.weight(.medium))
                                        .foregroundStyle(TalthoPalette.ink)
                                }
                                .padding(.horizontal, 12)
                                .padding(.vertical, 4)
                                .background(TalthoPalette.surface2)
                                .clipShape(Capsule())
                            }
                        }
                    }
                }
            }

            if !pendingFiles.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(pendingFiles) { file in
                            HStack(spacing: 8) {
                                Image(systemName: file.isImage ? "photo" : "doc")
                                    .font(.caption)
                                Text(file.name)
                                    .font(.caption)
                                    .lineLimit(1)
                                Button {
                                    pendingFiles.removeAll { $0.id == file.id }
                                } label: {
                                    Image(systemName: "xmark.circle.fill")
                                        .font(.caption)
                                        .foregroundStyle(TalthoPalette.faint)
                                }
                            }
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(TalthoPalette.surface2)
                            .clipShape(Capsule())
                        }
                    }
                }
            }

            if let chat, !store.isMember && chat.kind != .room && primaryAgent != nil {
                HStack(spacing: 8) {
                    Button {
                        showModelSheet = true
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "cpu")
                                .font(.caption2)
                            Text(modelButtonLabel)
                                .font(.caption.weight(.medium))
                                .lineLimit(1)
                            Image(systemName: "chevron.down")
                                .font(.system(size: 9, weight: .semibold))
                        }
                        .foregroundStyle(TalthoPalette.soft)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 4)
                        .background(TalthoPalette.surface2)
                        .clipShape(Capsule())
                    }
                    Spacer()
                }
            }

            HStack(alignment: .bottom, spacing: 8) {
                Menu {
                    PhotosPicker(selection: $selectedPhoto, matching: .images) {
                        Label(l.t("Foto kiezen", "Choose photo"), systemImage: "photo")
                    }
                    Button {
                        showDocPicker = true
                    } label: {
                        Label(l.t("Bestand kiezen", "Choose file"), systemImage: "doc")
                    }
                } label: {
                    Group {
                        if uploading {
                            ProgressView().frame(width: 30, height: 30)
                        } else {
                            Image(systemName: "plus.circle.fill")
                                .font(.system(size: 25))
                                .foregroundStyle(TalthoPalette.soft)
                        }
                    }
                }

                Button {
                    showMediaSheet = true
                } label: {
                    Image(systemName: "mic.circle.fill")
                        .font(.system(size: 25))
                        .foregroundStyle(TalthoPalette.soft)
                }
                .accessibilityLabel(l.t("Spraak en kluis", "Voice and vault"))

                TextField(l.t("Typ een bericht...", "Write a message..."), text: $draft, axis: .vertical)
                    .lineLimit(1...6)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(TalthoPalette.surface2)
                    .overlay(
                        RoundedRectangle(cornerRadius: 16, style: .continuous)
                            .stroke(TalthoPalette.line, lineWidth: 1)
                    )
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .foregroundStyle(TalthoPalette.ink)

                if isWorking && draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && pendingFiles.isEmpty {
                    Button {
                        Task { await store.stopChat(chatId) }
                    } label: {
                        Image(systemName: "stop.circle.fill")
                            .font(.system(size: 32))
                            .foregroundStyle(TalthoPalette.bad)
                    }
                    .accessibilityLabel(l.t("Stoppen", "Stop"))
                } else {
                    Button {
                        send()
                    } label: {
                        Image(systemName: "arrow.up.circle.fill")
                            .font(.system(size: 32))
                            .foregroundStyle(canSend ? TalthoPalette.copper : TalthoPalette.faint.opacity(0.5))
                    }
                    .disabled(!canSend)
                    .accessibilityLabel(l.t("Versturen", "Send"))
                }
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 12)
        .background(TalthoPalette.side)
    }

    private var canSend: Bool {
        !sending && (!draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !pendingFiles.isEmpty)
    }

    private func send() {
        let text = draft
        let files = pendingFiles
        draft = ""
        pendingFiles = []
        sending = true
        Task {
            defer { sending = false }
            let ok = await store.sendMessage(chatId: chatId, text: text, files: files)
            if !ok {
                draft = text
                pendingFiles = files
            }
        }
    }
}

// MARK: - Chat Media Sheet (Dictate, Read Aloud, Vault Reference)

private struct ChatMediaSheet: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss

    let chat: Chat?
    let primaryAgent: Agent?
    let latestReplyText: String
    @ObservedObject var voice: VoiceController
    let onInsertDraft: (String) -> Void

    @State private var vaultRefs: [VaultItem] = []
    @State private var loadingVault: Bool = false

    private var l: L10n { store.l10n }

    var body: some View {
        NavigationStack {
            List {
                Section(l.t("Dicteren", "Dictate")) {
                    Text(l.t("Spreek een bericht in en controleer de tekst voordat je hem in je concept zet.",
                             "Speak a message and review the text before inserting it into your draft."))
                        .font(.caption)
                        .foregroundStyle(TalthoPalette.faint)

                    HStack(spacing: 12) {
                        Button {
                            if voice.isRecording {
                                voice.stopDictation()
                            } else {
                                Task { await voice.startDictation(language: store.language, l: l) }
                            }
                        } label: {
                            Label(voice.isRecording ? l.t("Stop opname", "Stop recording") : l.t("Microfoon starten", "Start microphone"),
                                  systemImage: voice.isRecording ? "stop.circle.fill" : "mic.fill")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(voice.isRecording ? TalthoPalette.bad : TalthoPalette.copper)
                        }
                        Spacer()
                        if voice.isRecording {
                            ProgressView().controlSize(.small)
                        }
                    }

                    if !voice.statusMessage.isEmpty {
                        Text(voice.statusMessage)
                            .font(.caption)
                            .foregroundStyle(TalthoPalette.soft)
                    }

                    TextEditor(text: $voice.transcript)
                        .frame(minHeight: 80)

                    Button {
                        let text = voice.transcript.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !text.isEmpty else { return }
                        voice.stopDictation()
                        onInsertDraft(text)
                        voice.transcript = ""
                        dismiss()
                    } label: {
                        Text(l.t("In concept zetten", "Insert into draft"))
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                    }
                    .disabled(voice.isRecording || voice.transcript.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    .foregroundStyle(TalthoPalette.copper)
                }
                .listRowBackground(TalthoPalette.raised)

                Section(l.t("Laatste antwoord voorlezen", "Read latest reply")) {
                    if latestReplyText.isEmpty {
                        Text(l.t("Geen antwoord in beeld.", "No reply available."))
                            .font(.footnote)
                            .foregroundStyle(TalthoPalette.faint)
                    } else {
                        Button {
                            if voice.isSpeaking {
                                voice.stopSpeaking()
                            } else {
                                let voicePref = primaryAgent.flatMap { ag in
                                    store.settings.defaults.voices.first(where: { $0.agent == ag.id })?.answer
                                }
                                voice.speak(latestReplyText, voiceName: voicePref, language: store.language)
                            }
                        } label: {
                            Label(voice.isSpeaking ? l.t("Stop voorlezen", "Stop reading") : l.t("Voorlezen", "Read aloud"),
                                  systemImage: voice.isSpeaking ? "speaker.slash.fill" : "speaker.wave.2.fill")
                                .foregroundStyle(TalthoPalette.copper)
                        }
                    }
                }
                .listRowBackground(TalthoPalette.raised)

                if !store.isMember, let chat, chat.kind == .direct, let agent = primaryAgent {
                    Section(l.t("Kluisverwijzing", "Vault reference")) {
                        Text(l.t("Alleen de variabelenaam komt in je concept. De sleutel blijft buiten de chat.",
                                 "Only the variable name is inserted into your draft. The key stays out of chat."))
                            .font(.caption)
                            .foregroundStyle(TalthoPalette.faint)

                        if loadingVault {
                            ProgressView()
                        } else if vaultRefs.isEmpty {
                            Text(l.t("Geen API-sleutel met variabelenaam toegewezen aan \(agent.name).",
                                     "No named API key granted to \(agent.name)."))
                                .font(.footnote)
                                .foregroundStyle(TalthoPalette.faint)
                        } else {
                            ForEach(vaultRefs) { item in
                                Button {
                                    let hint = l.t(
                                        "Gebruik de omgevingsvariabele \(item.env_name) zonder de waarde te tonen.",
                                        "Use the environment variable \(item.env_name) without displaying its value."
                                    )
                                    onInsertDraft(hint)
                                    dismiss()
                                } label: {
                                    HStack {
                                        Text(item.name).foregroundStyle(TalthoPalette.ink)
                                        Spacer()
                                        Text(item.env_name)
                                            .font(.system(.caption, design: .monospaced))
                                            .foregroundStyle(TalthoPalette.copper)
                                    }
                                }
                            }
                        }
                    }
                    .listRowBackground(TalthoPalette.raised)
                }
            }
            .scrollContentBackground(.hidden)
            .background(TalthoPalette.bg.ignoresSafeArea())
            .navigationTitle(l.t("Spraak en hulpmiddelen", "Voice and tools"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(l.t("Sluiten", "Close")) {
                        voice.stopDictation()
                        dismiss()
                    }
                }
            }
            .task {
                guard !store.isMember, let agent = primaryAgent else { return }
                loadingVault = true
                defer { loadingVault = false }
                if case .vaultItems(let items) = try? await store.askRaw(.vaultItems) {
                    vaultRefs = items.filter {
                        $0.kind == .apiKey && $0.agents.contains(agent.id) && !$0.env_name.isEmpty
                    }
                }
            }
        }
    }
}

// MARK: - Message Rendering

private struct MessageBubble: View {
    @EnvironmentObject private var store: AppStore
    let message: ChatMessage
    let highlighted: Bool
    let onTapFile: (TalthoFile) -> Void

    private var l: L10n { store.l10n }
    private var isOwner: Bool { message.author == .owner }
    private var prefs: PersonalSettings { store.settings.preferences }

    private var authorLabel: String {
        switch message.author {
        case .owner: return store.ownerName.isEmpty ? l.t("Jij", "You") : store.ownerName
        case .taltho: return "Taltho"
        case .agent(let id): return store.agent(for: id)?.name ?? l.t("Verwijderde agent", "Deleted agent")
        }
    }

    private var bubbleBackground: Color {
        if !isOwner { return TalthoPalette.raised }
        switch prefs.bubble_style {
        case .full: return TalthoPalette.bubble
        case .tint: return TalthoPalette.copper.opacity(0.14)
        case .off: return Color.clear
        }
    }

    private var bubbleBorder: Color {
        if highlighted { return TalthoPalette.copper }
        if !isOwner { return TalthoPalette.line }
        switch prefs.bubble_style {
        case .full, .tint: return TalthoPalette.copper.opacity(0.32)
        case .off: return TalthoPalette.line.opacity(0.6)
        }
    }

    var body: some View {
        if message.author == .taltho {
            talthoTaskRow
        } else {
            standardBubble
        }
    }

    private var talthoTaskRow: some View {
        let text = message.plainText
        return VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Image(systemName: "play.fill")
                    .font(.caption2)
                    .foregroundStyle(TalthoPalette.copper)
                Text(text.isEmpty ? "Taltho" : text)
                    .font(.footnote)
                    .foregroundStyle(TalthoPalette.soft)
                    .lineLimit(4)
                Spacer()
                if message.at > 0 {
                    Text(TalthoFormat.clock(message.at, timeZoneId: store.serverZone))
                        .font(.caption2)
                        .foregroundStyle(TalthoPalette.faint)
                }
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(TalthoPalette.surface2.opacity(0.75))
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    private var standardBubble: some View {
        HStack {
            if isOwner { Spacer(minLength: 36) }

            VStack(alignment: .leading, spacing: 8) {
                if !isOwner {
                    HStack(spacing: 8) {
                        if case .agent(let id) = message.author, let agent = store.agent(for: id) {
                            AgentFaceView(agent: agent, size: 28, busy: message.state == .working, still: message.state != .working)
                        }
                        Text(authorLabel)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(TalthoPalette.soft)
                        Spacer()
                        if message.at > 0 {
                            Text(TalthoFormat.clock(message.at, timeZoneId: store.serverZone))
                                .font(.caption2)
                                .foregroundStyle(TalthoPalette.faint)
                        }
                    }
                }

                GroupedPartsView(
                    parts: message.parts,
                    working: message.state == .working,
                    onTapFile: onTapFile
                )

                HStack(spacing: 8) {
                    if message.state == .failed {
                        Text(l.t("Mislukt", "Failed"))
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(TalthoPalette.bad)
                    } else if message.state == .stopped {
                        Text(l.t("Gestopt", "Stopped"))
                            .font(.caption2)
                            .foregroundStyle(TalthoPalette.faint)
                    }
                    Spacer()
                    if isOwner && message.at > 0 {
                        Text(TalthoFormat.clock(message.at, timeZoneId: store.serverZone))
                            .font(.caption2)
                            .foregroundStyle(TalthoPalette.faint)
                    }
                    if !message.plainText.isEmpty && !prefs.compact_messages {
                        Button {
                            UIPasteboard.general.string = message.plainText
                            store.showToast(l.t("Gekopieerd", "Copied"))
                        } label: {
                            Image(systemName: "doc.on.doc")
                                .font(.caption2)
                                .foregroundStyle(TalthoPalette.faint)
                        }
                        .accessibilityLabel(l.t("Kopieer bericht", "Copy message"))
                    }
                }
            }
            .padding(12)
            .background(bubbleBackground)
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .stroke(bubbleBorder, lineWidth: highlighted ? 2 : 1)
            )
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contextMenu {
                if !message.plainText.isEmpty {
                    Button {
                        UIPasteboard.general.string = message.plainText
                        store.showToast(l.t("Gekopieerd", "Copied"))
                    } label: {
                        Label(l.t("Kopieer bericht", "Copy message"), systemImage: "doc.on.doc")
                    }
                }
            }

            if !isOwner { Spacer(minLength: 20) }
        }
    }
}

private enum PartGroup: Identifiable {
    case steps(id: Int, items: [Part])
    case single(id: Int, part: Part)
    var id: Int {
        switch self {
        case .steps(let id, _): return id
        case .single(let id, _): return id
        }
    }
}

private struct GroupedPartsView: View {
    @EnvironmentObject private var store: AppStore
    let parts: [Part]
    let working: Bool
    let onTapFile: (TalthoFile) -> Void

    private var groups: [PartGroup] {
        var result: [PartGroup] = []
        var i = 0
        while i < parts.count {
            if parts[i].isStep {
                let start = i
                var collected: [Part] = []
                while i < parts.count && parts[i].isStep {
                    collected.append(parts[i])
                    i += 1
                }
                result.append(.steps(id: start, items: collected))
            } else {
                result.append(.single(id: i, part: parts[i]))
                i += 1
            }
        }
        return result
    }

    var body: some View {
        ForEach(groups) { group in
            switch group {
            case .steps(_, let items):
                StepsClusterView(
                    steps: items,
                    working: working,
                    defaultExpanded: store.settings.preferences.show_steps
                )
            case .single(_, let part):
                SinglePartView(part: part, onTapFile: onTapFile)
            }
        }
    }
}

private struct StepsClusterView: View {
    @EnvironmentObject private var store: AppStore
    let steps: [Part]
    let working: Bool
    let defaultExpanded: Bool
    @State private var expanded: Bool = false

    private var l: L10n { store.l10n }

    private var summaryTitle: String {
        if let last = steps.last {
            switch last {
            case .tool(let t):
                let name = t.title.isEmpty ? l.t("Hulpmiddel", "Tool") : t.title
                if working || steps.count == 1 { return name }
            case .thought:
                if working { return l.t("Denkt na", "Thinking") }
                if steps.count == 1 { return l.t("Nagedacht", "Thought") }
            default: break
            }
        }
        return "\(steps.count) \(l.t("stappen", "steps"))"
    }

    var body: some View {
        DisclosureGroup(isExpanded: $expanded) {
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(steps.enumerated()), id: \.offset) { _, step in
                    switch step {
                    case .thought(let raw):
                        if !raw.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            Text(raw.trimmingCharacters(in: .whitespacesAndNewlines))
                                .font(.footnote)
                                .foregroundStyle(TalthoPalette.soft)
                        }
                    case .tool(let tool):
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 8) {
                                Image(systemName: toolIcon(tool.state))
                                    .font(.caption)
                                    .foregroundStyle(toolColor(tool.state))
                                Text(tool.title.isEmpty ? tool.kind : tool.title)
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(TalthoPalette.ink)
                            }
                            if !tool.input.isEmpty && tool.input != tool.title {
                                Text(tool.input)
                                    .font(.system(.caption2, design: .monospaced))
                                    .foregroundStyle(TalthoPalette.soft)
                                    .textSelection(.enabled)
                            }
                            if !tool.output.isEmpty {
                                Text(tool.output)
                                    .font(.system(.caption2, design: .monospaced))
                                    .foregroundStyle(TalthoPalette.faint)
                                    .textSelection(.enabled)
                            }
                        }
                        .padding(8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(TalthoPalette.bg.opacity(0.5))
                        .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
                    default: EmptyView()
                    }
                }
            }
            .padding(.top, 8)
        } label: {
            HStack(spacing: 8) {
                if working {
                    ProgressView().controlSize(.mini)
                } else {
                    Image(systemName: "wrench.and.screwdriver")
                        .font(.caption)
                        .foregroundStyle(TalthoPalette.faint)
                }
                Text(summaryTitle)
                    .font(.caption.weight(.medium))
                    .foregroundStyle(TalthoPalette.soft)
                    .lineLimit(1)
            }
        }
        .padding(8)
        .background(TalthoPalette.surface2)
        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        .onAppear {
            if defaultExpanded { expanded = true }
        }
    }
}

private struct SinglePartView: View {
    @EnvironmentObject private var store: AppStore
    let part: Part
    let onTapFile: (TalthoFile) -> Void

    private var textFont: Font {
        switch store.settings.preferences.chat_text_size {
        case .small: return .subheadline
        case .normal: return .body
        case .large: return .title3
        }
    }

    var body: some View {
        switch part {
        case .text(let raw):
            if !raw.isEmpty {
                MarkdownContentView(text: raw, bodyFont: textFont)
            }
        case .file(let file):
            AttachmentView(file: file, onTap: { onTapFile(file) })
        case .plan(let steps):
            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(steps.enumerated()), id: \.offset) { _, step in
                    HStack(spacing: 8) {
                        Image(systemName: toolIcon(step.state))
                            .font(.caption)
                            .foregroundStyle(toolColor(step.state))
                        Text(step.text)
                            .font(.footnote)
                            .foregroundStyle(TalthoPalette.ink)
                    }
                }
            }
            .padding(8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(TalthoPalette.surface2)
            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        case .notice(let level, let text):
            let isAcpNote = level == .info && !text.hasPrefix("#")
            if !isAcpNote || store.settings.preferences.show_acp_notices {
                Text(TalthoHelpers.routingNotice(text, l: store.l10n))
                    .font(.footnote)
                    .foregroundStyle(level == .error ? TalthoPalette.bad : (level == .warning ? TalthoPalette.warn : TalthoPalette.soft))
                    .padding(8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background((level == .error ? TalthoPalette.bad : TalthoPalette.warn).opacity(0.12))
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
            }
        case .thought, .tool:
            EmptyView()
        }
    }
}

/// Renders Markdown splitting fenced code blocks into copyable monospace cards.
private struct MarkdownContentView: View {
    @EnvironmentObject private var store: AppStore
    let text: String
    let bodyFont: Font

    private enum Block: Identifiable {
        case prose(Int, String)
        case code(Int, lang: String, content: String)
        var id: Int {
            switch self {
            case .prose(let i, _): return i
            case .code(let i, _, _): return i
            }
        }
    }

    private var blocks: [Block] {
        var result: [Block] = []
        let lines = text.components(separatedBy: "\n")
        var proseBuf: [String] = []
        var codeBuf: [String] = []
        var inCode = false
        var codeLang = ""
        var counter = 0

        func flushProse() {
            let joined = proseBuf.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            if !joined.isEmpty {
                result.append(.prose(counter, joined))
                counter += 1
            }
            proseBuf.removeAll()
        }

        for line in lines {
            if line.hasPrefix("```") {
                if inCode {
                    result.append(.code(counter, lang: codeLang, content: codeBuf.joined(separator: "\n")))
                    counter += 1
                    codeBuf.removeAll()
                    codeLang = ""
                    inCode = false
                } else {
                    flushProse()
                    codeLang = String(line.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                    inCode = true
                }
            } else if inCode {
                codeBuf.append(line)
            } else {
                proseBuf.append(line)
            }
        }
        if inCode {
            result.append(.code(counter, lang: codeLang, content: codeBuf.joined(separator: "\n")))
        } else {
            flushProse()
        }
        return result
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(blocks) { block in
                switch block {
                case .prose(_, let content):
                    if let attributed = try? AttributedString(
                        markdown: content,
                        options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)
                    ) {
                        Text(attributed)
                            .font(bodyFont)
                            .foregroundStyle(TalthoPalette.ink)
                            .textSelection(.enabled)
                    } else {
                        Text(content)
                            .font(bodyFont)
                            .foregroundStyle(TalthoPalette.ink)
                            .textSelection(.enabled)
                    }
                case .code(_, let lang, let content):
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text(lang.isEmpty ? "code" : lang)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(TalthoPalette.faint)
                            Spacer()
                            Button {
                                UIPasteboard.general.string = content
                                store.showToast(store.l10n.t("Gekopieerd", "Copied"))
                            } label: {
                                Label(store.l10n.t("Kopieer", "Copy"), systemImage: "doc.on.doc")
                                    .font(.caption2)
                                    .foregroundStyle(TalthoPalette.copper)
                            }
                        }
                        ScrollView(.horizontal, showsIndicators: false) {
                            Text(content)
                                .font(.system(.caption, design: .monospaced))
                                .foregroundStyle(TalthoPalette.ink)
                                .textSelection(.enabled)
                        }
                    }
                    .padding(12)
                    .background(TalthoPalette.surface2)
                    .overlay(
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .stroke(TalthoPalette.line, lineWidth: 1)
                    )
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                }
            }
        }
    }
}

private struct AttachmentView: View {
    @EnvironmentObject private var store: AppStore
    let file: TalthoFile
    let onTap: () -> Void
    @State private var imageData: Data?

    var body: some View {
        Button(action: onTap) {
            VStack(alignment: .leading, spacing: 8) {
                if file.isImage, let imageData, let uiImage = UIImage(data: imageData) {
                    Image(uiImage: uiImage)
                        .resizable()
                        .scaledToFit()
                        .frame(maxHeight: 240)
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
                HStack(spacing: 8) {
                    Image(systemName: file.isImage ? "photo" : (file.isPdf ? "doc.richtext" : "doc.fill"))
                        .foregroundStyle(TalthoPalette.copper)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(file.name.isEmpty ? store.l10n.t("Bestand", "File") : file.name)
                            .font(.footnote.weight(.medium))
                            .foregroundStyle(TalthoPalette.ink)
                            .lineLimit(1)
                        Text(TalthoFormat.bytes(file.size))
                            .font(.caption2)
                            .foregroundStyle(TalthoPalette.faint)
                    }
                    Spacer()
                    Image(systemName: "arrow.up.left.and.arrow.down.right")
                        .font(.caption2)
                        .foregroundStyle(TalthoPalette.faint)
                }
                .padding(8)
                .background(TalthoPalette.surface2)
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
            }
        }
        .buttonStyle(.plain)
        .task {
            if file.isImage && imageData == nil {
                imageData = try? await store.downloadAttachment(file)
            }
        }
    }
}

private struct QuestionCard: View {
    @EnvironmentObject private var store: AppStore
    let question: Question
    @State private var sending: Bool = false
    @State private var showRaw: Bool = false

    private var l: L10n { store.l10n }

    var body: some View {
        let who = store.agent(for: question.agent)?.name ?? "Agent"
        let parsed: (main: String, raw: String?) = (!question.detail.isEmpty && question.detail != question.title)
            ? TalthoHelpers.readablePermission(question.detail)
            : (main: "", raw: nil)
        let titleText = question.title == "Run this command with sudo?"
            ? l.t("Deze opdracht met sudo uitvoeren?", "Run this command with sudo?")
            : question.title

        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: question.kind == .confirm ? "shield.lefthalf.filled" : "questionmark.circle.fill")
                    .foregroundStyle(TalthoPalette.copper)
                Text("\(who) \(question.kind == .confirm ? l.t("vraagt toestemming:", "asks permission:") : l.t("vraagt:", "asks:")) \(titleText)")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(TalthoPalette.ink)
            }
            if !parsed.main.isEmpty {
                Text(parsed.main)
                    .font(.system(.caption, design: .monospaced))
                    .foregroundStyle(TalthoPalette.soft)
                    .padding(8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(TalthoPalette.surface2)
                    .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
            }
            if let raw = parsed.raw {
                DisclosureGroup(isExpanded: $showRaw) {
                    Text(raw)
                        .font(.system(.caption2, design: .monospaced))
                        .foregroundStyle(TalthoPalette.faint)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 4)
                } label: {
                    Text(l.t("Overige gegevens", "More details"))
                        .font(.caption)
                        .foregroundStyle(TalthoPalette.faint)
                }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(question.choices) { choice in
                        let label: String = {
                            switch choice.kind {
                            case "allow_once": return l.t("Toestaan", "Allow")
                            case "reject_once": return l.t("Weigeren", "Refuse")
                            default: return choice.name
                            }
                        }()
                        let isPrimary = choice.kind == "allow_once" || choice.kind == "allow" || choice.kind == "primary" || (question.kind == .choice && choice.kind.isEmpty)
                        Button {
                            sending = true
                            Task {
                                await store.decide(question: question, choiceId: choice.id)
                                sending = false
                            }
                        } label: {
                            Text(label)
                                .font(.footnote.weight(.semibold))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(isPrimary ? TalthoPalette.copper : TalthoPalette.surface2)
                                .foregroundStyle(isPrimary ? TalthoPalette.onAccent : TalthoPalette.ink)
                                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                        }
                        .disabled(sending)
                    }
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(TalthoPalette.raised)
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(TalthoPalette.copper.opacity(0.6), lineWidth: 1)
        )
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

private func toolIcon(_ state: ToolState) -> String {
    switch state {
    case .pending: return "circle"
    case .working: return "arrow.trianglehead.2.clockwise"
    case .done: return "checkmark.circle.fill"
    case .failed: return "xmark.circle.fill"
    }
}

private func toolColor(_ state: ToolState) -> Color {
    switch state {
    case .pending: return TalthoPalette.faint
    case .working: return TalthoPalette.copper
    case .done: return TalthoPalette.ok
    case .failed: return TalthoPalette.bad
    }
}
