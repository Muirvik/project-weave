// Main tabbed interface for Owner (Chats, Agents, Workspace, Settings) and Member (Chats, Device) with global toasts.

import SwiftUI

struct RootTabView: View {
    @EnvironmentObject private var store: AppStore
    @State private var selectedTab: Int = 0
    @State private var chatNavPath = NavigationPath()

    private var l: L10n { store.l10n }

    private var totalUnread: Int {
        store.chats.filter { !$0.archived }.reduce(0) { $0 + Int($1.unread) }
    }

    private var workspaceBadge: Int {
        store.skillProposals.count
    }

    var body: some View {
        ZStack(alignment: .top) {
            TabView(selection: $selectedTab) {
                ChatListView(navPath: $chatNavPath)
                    .tabItem {
                        Label(l.t("Gesprekken", "Chats"), systemImage: "bubble.left.and.bubble.right")
                    }
                    .badge(totalUnread)
                    .tag(0)

                if store.isMember {
                    MemberDeviceView()
                        .tabItem {
                            Label(l.t("Apparaat", "Device"), systemImage: "iphone")
                        }
                        .tag(1)
                } else {
                    AgentsView { chat in
                        openChat(chat.id)
                    }
                    .tabItem {
                        Label("Agents", systemImage: "sparkles")
                    }
                    .tag(1)

                    WorkspaceView(onOpenChat: { chatId in
                        openChat(chatId)
                    }, onOpenNewAgent: {
                        selectedTab = 1
                    })
                    .tabItem {
                        Label(l.t("Werkplek", "Workspace"), systemImage: "square.grid.2x2")
                    }
                    .badge(workspaceBadge)
                    .tag(2)

                    SettingsView(onOpenChat: { chatId in
                        openChat(chatId)
                    })
                    .tabItem {
                        Label(l.t("Instellingen", "Settings"), systemImage: "gearshape")
                    }
                    .tag(3)
                }
            }
            .tint(TalthoPalette.copper)

            if let toast = store.toastMessage {
                ToastBanner(message: toast, isError: store.toastIsError) {
                    store.dismissToast()
                }
                .padding(.top, 8)
                .transition(.move(edge: .top).combined(with: .opacity))
                .zIndex(10)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: store.toastMessage)
        .onChange(of: store.requestedChatId) { _, chatId in
            guard let chatId, !chatId.isEmpty else { return }
            store.requestedChatId = nil
            openChat(chatId)
        }
    }

    private func openChat(_ chatId: String) {
        selectedTab = 0
        chatNavPath = NavigationPath()
        chatNavPath.append(chatId)
    }
}
