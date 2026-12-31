// The whole app: the list and a chat (side by side on a wide iPad), with everything else on a sheet behind the menu key.

import SwiftUI

enum AppSection: String, Identifiable {
    case agents, workspace, settings, device
    var id: String { rawValue }
}

struct RootView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.horizontalSizeClass) private var width
    @State private var section: AppSection?
    /// The open chat, or nothing. A list, so the phone can push it.
    @State private var path: [String] = []

    private var l: L10n { store.l10n }

    var body: some View {
        ZStack(alignment: .top) {
            if width == .regular {
                NavigationSplitView {
                    ChatListView(path: $path, section: $section, beside: true)
                        .toolbar(.hidden, for: .navigationBar)
                        .overlay(alignment: .trailing) { Rectangle().fill(TalthoPalette.line).frame(width: 1).ignoresSafeArea() }
                        .navigationSplitViewColumnWidth(min: 300, ideal: 340, max: 400)
                } detail: {
                    NavigationStack {
                        if let id = path.last {
                            ChatDetailView(chatId: id).id(id)
                        } else {
                            nobody
                        }
                    }
                }
                .navigationSplitViewStyle(.balanced)
            } else {
                NavigationStack(path: $path) {
                    ChatListView(path: $path, section: $section)
                        .toolbar(.hidden, for: .navigationBar)
                        .navigationDestination(for: String.self) { ChatDetailView(chatId: $0) }
                }
            }

            if let toast = store.toastMessage {
                ToastBanner(message: toast, isError: store.toastIsError) {
                    store.dismissToast()
                }
                .padding(.top, 8)
                .transition(.move(edge: .top).combined(with: .opacity))
                .zIndex(10)
            }
        }
        .tint(TalthoPalette.accent)
        .animation(.easeInOut(duration: 0.2), value: store.toastMessage)
        .sheet(item: $section) { place in
            Group {
                switch place {
                case .agents: AgentsView { openChat($0.id) }
                case .workspace: WorkspaceView(onOpenChat: openChat, onOpenNewAgent: { section = .agents })
                case .settings: SettingsView(onOpenChat: openChat)
                case .device: MemberDeviceView()
                }
            }
            .tint(TalthoPalette.accent)
            .presentationDragIndicator(.visible)
        }
        .onChange(of: store.requestedChatId) { _, chatId in
            guard let chatId, !chatId.isEmpty else { return }
            store.requestedChatId = nil
            openChat(chatId)
        }
        // A deleted chat does not stay open beside the list.
        .onChange(of: store.chats.map(\.id)) { _, ids in
            if width == .regular, let id = path.last, !ids.isEmpty, !ids.contains(id) { path = [] }
        }
    }

    private var nobody: some View {
        VStack(spacing: 16) {
            HStack(spacing: 12) {
                ForEach(store.agents.filter { $0.parent == nil }.prefix(3)) { AgentFaceView(agent: $0, size: 72) }
            }
            Text(l.t("Met wie wil je praten?", "Who do you want to talk to?"))
                .font(.title3.weight(.semibold))
                .foregroundStyle(TalthoPalette.ink)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(TalthoPalette.bg.ignoresSafeArea())
    }

    private func openChat(_ chatId: String) {
        section = nil
        path = [chatId]
    }
}

/// A round key of 44 points, as at the top of every screen.
struct RoundKey: View {
    let icon: String
    var filled = false
    var body: some View {
        Image(systemName: icon)
            .font(.system(size: 17, weight: .medium))
            .foregroundStyle(filled ? TalthoPalette.onMain : TalthoPalette.ink)
            .frame(width: 44, height: 44)
            .background(filled ? TalthoPalette.main : TalthoPalette.surface2, in: Circle())
            .contentShape(Circle())
    }
}

/// Adds "Close" to a section that opened on a sheet.
struct SheetClose: ViewModifier {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss
    func body(content: Content) -> some View {
        content.toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { dismiss() } label: { Image(systemName: "xmark") }
                    .accessibilityLabel(store.l10n.t("Sluiten", "Close"))
            }
        }
    }
}
