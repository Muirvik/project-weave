// Native preview sheet for images, PDFs (PDFKit), text files (first 64 KB) and share/save to iOS Files.

import PDFKit
import SwiftUI
import UIKit

struct FilePreviewSheet: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss

    let file: TalthoFile
    var metaLine: String = ""
    var chatId: String? = nil
    var onOpenChat: ((String) -> Void)? = nil
    var onDelete: (() -> Void)? = nil

    @State private var loadedData: Data?
    @State private var loading: Bool = true
    @State private var loadError: String?
    @State private var export: FileExport?
    @State private var sharing = false
    @State private var shareError: String?
    @State private var confirmDelete: Bool = false

    private var l: L10n { store.l10n }
    private var kind: FileKind { TalthoHelpers.fileKind(of: file) }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                if !metaLine.isEmpty {
                    Text(metaLine)
                        .font(.caption)
                        .foregroundStyle(TalthoPalette.faint)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                        .background(TalthoPalette.side)
                }

                ZStack {
                    TalthoPalette.bg.ignoresSafeArea()
                    if loading {
                        ProgressView(l.t("Laden...", "Loading..."))
                    } else if let loadError {
                        VStack(spacing: 12) {
                            Image(systemName: "exclamationmark.triangle")
                                .font(.largeTitle)
                                .foregroundStyle(TalthoPalette.warn)
                            Text(loadError)
                                .font(.subheadline)
                                .foregroundStyle(TalthoPalette.soft)
                                .multilineTextAlignment(.center)
                        }
                        .padding(24)
                    } else if kind == .other {
                        unsupportedView
                    } else if let data = loadedData {
                        previewContent(data: data)
                    }
                }

                Divider().overlay(TalthoPalette.line)
                HStack(spacing: 12) {
                    if sharing {
                        ProgressView()
                    } else if !loading && loadError == nil {
                        Button { sharing = true } label: {
                            Label(l.t("Deel / Bewaar", "Share / Save"), systemImage: "square.and.arrow.up")
                                .font(.subheadline.weight(.medium))
                        }
                        .foregroundStyle(TalthoPalette.accent)
                    }
                    if let chatId, let onOpenChat {
                        Button {
                            dismiss()
                            onOpenChat(chatId)
                        } label: {
                            Label(l.t("Naar gesprek", "Go to chat"), systemImage: "bubble.left")
                                .font(.subheadline.weight(.medium))
                        }
                        .foregroundStyle(TalthoPalette.ink)
                    }
                    Spacer()
                    if onDelete != nil && !store.isMember {
                        Button(role: .destructive) {
                            confirmDelete = true
                        } label: {
                            Label(l.t("Verwijder", "Delete"), systemImage: "trash")
                                .font(.subheadline.weight(.medium))
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
                .background(TalthoPalette.side)
            }
            .navigationTitle(file.name.isEmpty ? l.t("Bestand zonder naam", "Unnamed file") : file.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(l.t("Sluiten", "Close")) { dismiss() }
                }
            }
            .task {
                await loadFile()
            }
            .task(id: sharing) {
                guard sharing else { return }
                defer { sharing = false }
                do {
                    export = try await store.exportAttachment(file, preview: loadedData)
                } catch is CancellationError {
                    return
                } catch {
                    shareError = (error as? TalthoError)?.localized(l) ?? error.localizedDescription
                }
            }
            .sheet(item: $export) { item in
                ShareFileView(url: item.url)
                    .onDisappear { item.cleanup() }
            }
            .alert(l.t("Delen mislukt", "Could not share"), isPresented: Binding(
                get: { shareError != nil }, set: { if !$0 { shareError = nil } }
            )) {
                Button("OK") { shareError = nil }
            } message: { Text(shareError ?? "") }
            .confirmationDialog(
                l.t("Bestand definitief verwijderen?", "Delete this file permanently?"),
                isPresented: $confirmDelete,
                titleVisibility: .visible
            ) {
                Button(l.t("Verwijderen", "Delete"), role: .destructive) {
                    Task {
                        if await store.runAction(.deleteFile(id: file.id), successToast: l.t("Bestand verwijderd", "File deleted")) != nil {
                            onDelete?()
                            dismiss()
                        }
                    }
                }
                Button(l.t("Annuleer", "Cancel"), role: .cancel) {}
            }
        }
    }

    @ViewBuilder
    private func previewContent(data: Data) -> some View {
        switch kind {
        case .image:
            if let uiImage = UIImage(data: data) {
                ScrollView([.horizontal, .vertical]) {
                    Image(uiImage: uiImage)
                        .resizable()
                        .scaledToFit()
                        .padding(12)
                }
            } else {
                unsupportedView
            }
        case .pdf:
            PDFKitView(data: data)
        case .text:
            let text = String(decoding: data, as: UTF8.self)
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    if text.isEmpty {
                        Text(l.t("Dit bestand is leeg.", "This file is empty."))
                            .foregroundStyle(TalthoPalette.faint)
                    } else {
                        Text(text)
                            .font(.system(.footnote, design: .monospaced))
                            .foregroundStyle(TalthoPalette.ink)
                            .textSelection(.enabled)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    if file.size > 65536 {
                        Text(l.t("Alleen het begin van dit grote bestand is getoond.", "Only the beginning of this large file is shown."))
                            .font(.caption)
                            .foregroundStyle(TalthoPalette.faint)
                    }
                }
                .padding(16)
            }
        default:
            unsupportedView
        }
    }

    private var unsupportedView: some View {
        VStack(spacing: 12) {
            Image(systemName: "doc.fill")
                .font(.system(size: 40))
                .foregroundStyle(TalthoPalette.accent)
            Text(file.name)
                .font(.headline)
                .foregroundStyle(TalthoPalette.ink)
            Text(TalthoFormat.bytes(file.size))
                .font(.subheadline)
                .foregroundStyle(TalthoPalette.soft)
            Text(l.t("Voor dit soort bestand is geen voorbeeld. Gebruik Deel / Bewaar om het te openen.",
                     "There is no preview for this kind of file. Use Share / Save to open it."))
                .font(.footnote)
                .foregroundStyle(TalthoPalette.faint)
                .multilineTextAlignment(.center)
        }
        .padding(24)
    }

    private func loadFile() async {
        loading = true
        loadError = nil
        do {
            let maxBytes: Int? = (kind == .text && file.size > 65536) ? 65536 : nil
            if kind != .other {
                loadedData = try await store.downloadAttachment(file, maxBytes: maxBytes)
            }
        } catch let err as TalthoError {
            loadError = err.localized(l)
        } catch {
            loadError = error.localizedDescription
        }
        loading = false
    }
}

private struct ShareFileView: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [url], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

private struct PDFKitView: UIViewRepresentable {
    let data: Data

    func makeUIView(context: Context) -> PDFView {
        let pdf = PDFView()
        pdf.autoScales = true
        pdf.document = PDFDocument(data: data)
        return pdf
    }

    func updateUIView(_ uiView: PDFView, context: Context) {
        if uiView.document == nil {
            uiView.document = PDFDocument(data: data)
        }
    }
}
