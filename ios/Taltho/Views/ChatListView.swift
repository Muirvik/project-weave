// Conversation list matching web/src/side.rs: Direct agents, Channels (rooms), Threads, Archive, global Search and First Steps.

import SwiftUI

struct ChatListView: View {
    @EnvironmentObject private var store: AppStore
    @Binding var navPath: NavigationPath

    @State private var filterText: String = ""
    @State private var showArchive: Bool = false
    @State private var showNewRoom: Bool = false
    @State private var showNewAgent: Bool = false
    @State private var showGlobalSearch: Bool = false
    @State private var confirmDeleteChat: Chat?

    private var l: L10n { store.l10n }

    var body: some View {
        NavigationStack(path: $navPath) {
            ZStack {
                TalthoPalette.bg.ignoresSafeArea()

                let direct = store.sortedChats(kind: .direct, archived: false, filter: filterText)
                let rooms = store.sortedChats(kind: .room, archived: false, filter: filterText)
                let threads = store.sortedChats(kind: .thread, archived: false, filter: filterText)
                let archived = store.sortedChats(kind: .thread, archived: true, filter: filterText)

                List {
                    if store.connection == .reconnecting {
                        HStack(spacing: 8) {
                            ProgressView()
                            Text(l.t("Opnieuw verbinden...", "Reconnecting..."))
                                .font(.footnote)
                                .foregroundStyle(TalthoPalette.warn)
                        }
                        .listRowBackground(TalthoPalette.raised)
                    }

                    if !store.isMember && store.agents.isEmpty {
                        FirstStepsCard(
                            onNewAgent: { showNewAgent = true }
                        )
                        .listRowBackground(TalthoPalette.raised)
                    }

                    if store.isMember && direct.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            Text(l.t("De eigenaar moet je eerst een agent toewijzen.",
                                     "The owner needs to grant you access to an agent."))
                                .font(.subheadline)
                                .foregroundStyle(TalthoPalette.soft)
                            Button(l.t("Toegang vernieuwen", "Refresh access")) {
                                Task { await store.refreshStart() }
                            }
                            .foregroundStyle(TalthoPalette.copper)
                        }
                        .padding(.vertical, 6)
                        .listRowBackground(TalthoPalette.raised)
                    }

                    if !direct.isEmpty {
                        Section {
                            ForEach(direct) { chat in
                                NavigationLink(value: chat.id) {
                                    ChatRow(chat: chat)
                                }
                                .listRowBackground(TalthoPalette.raised)
                            }
                        } header: {
                            sectionHeader(title: "Agents", addAction: store.isMember ? nil : { showNewAgent = true })
                        }
                    }

                    if !store.isMember && (!rooms.isEmpty || !store.agents.isEmpty) {
                        Section {
                            if rooms.isEmpty {
                                Text(l.t("Nog geen kanalen. Tik op + voor een groepsgesprek.",
                                         "No channels yet. Tap + for a group conversation."))
                                    .font(.caption)
                                    .foregroundStyle(TalthoPalette.faint)
                                    .listRowBackground(TalthoPalette.raised)
                            } else {
                                ForEach(rooms) { chat in
                                    NavigationLink(value: chat.id) {
                                        ChatRow(chat: chat)
                                    }
                                    .listRowBackground(TalthoPalette.raised)
                                }
                            }
                        } header: {
                            sectionHeader(title: l.t("Kanalen", "Channels"), addAction: { showNewRoom = true })
                        }
                    }

                    if !threads.isEmpty {
                        Section(header: Text("Threads")) {
                            ForEach(threads) { chat in
                                NavigationLink(value: chat.id) {
                                    ChatRow(chat: chat)
                                }
                                .swipeActions(edge: .trailing) {
                                    if !store.isMember {
                                        Button {
                                            var updated = chat
                                            updated.archived = true
                                            Task { _ = await store.saveChat(updated) }
                                        } label: {
                                            Label(l.t("Archiveer", "Archive"), systemImage: "archivebox")
                                        }
                                        .tint(TalthoPalette.warn)

                                        Button(role: .destructive) {
                                            confirmDeleteChat = chat
                                        } label: {
                                            Label(l.t("Verwijder", "Delete"), systemImage: "trash")
                                        }
                                    }
                                }
                                .listRowBackground(TalthoPalette.raised)
                            }
                        }
                    }

                    if !archived.isEmpty {
                        Section {
                            DisclosureGroup(isExpanded: $showArchive) {
                                ForEach(archived) { chat in
                                    NavigationLink(value: chat.id) {
                                        ChatRow(chat: chat)
                                    }
                                    .swipeActions(edge: .trailing) {
                                        if !store.isMember {
                                            Button {
                                                var updated = chat
                                                updated.archived = false
                                                Task { _ = await store.saveChat(updated) }
                                            } label: {
                                                Label(l.t("Terugzetten", "Restore"), systemImage: "arrow.uturn.backward")
                                            }
                                            .tint(TalthoPalette.ok)

                                            Button(role: .destructive) {
                                                confirmDeleteChat = chat
                                            } label: {
                                                Label(l.t("Verwijder", "Delete"), systemImage: "trash")
                                            }
                                        }
                                    }
                                }
                            } label: {
                                Label(l.t("Archief (\(archived.count))", "Archive (\(archived.count))"), systemImage: "archivebox")
                                    .foregroundStyle(TalthoPalette.soft)
                            }
                            .listRowBackground(TalthoPalette.raised)
                        }
                    }
                }
                .scrollContentBackground(.hidden)
                .refreshable {
                    await store.refreshStart()
                }
            }
            .navigationTitle(store.serverDisplayName)
            .searchable(text: $filterText, prompt: l.t("Filter gesprekken", "Filter chats"))
            .navigationDestination(for: String.self) { chatId in
                ChatDetailView(chatId: chatId)
            }
            .toolbar {
                if !store.isMember {
                    ToolbarItem(placement: .topBarLeading) {
                        Button {
                            showGlobalSearch = true
                        } label: {
                            Image(systemName: "magnifyingglass")
                                .foregroundStyle(TalthoPalette.copper)
                        }
                        .accessibilityLabel(l.t("Zoek in berichten", "Search messages"))
                    }
                    ToolbarItem(placement: .topBarTrailing) {
                        Menu {
                            Button {
                                showNewRoom = true
                            } label: {
                                Label(l.t("Nieuw kanaal", "New channel"), systemImage: "person.2")
                            }
                            Button {
                                showNewAgent = true
                            } label: {
                                Label(l.t("Nieuwe agent", "New agent"), systemImage: "sparkles")
                            }
                        } label: {
                            Image(systemName: "plus.circle.fill")
                                .foregroundStyle(TalthoPalette.copper)
                        }
                        .accessibilityLabel(l.t("Nieuw", "New"))
                    }
                }
            }
            .sheet(isPresented: $showNewRoom) {
                RoomEditorView(existing: nil) { created in
                    showNewRoom = false
                    navPath.append(created.id)
                }
            }
            .sheet(isPresented: $showNewAgent) {
                NavigationStack {
                    AgentEditorView(existing: nil) { agent in
                        showNewAgent = false
                        if let direct = store.delegationChat(for: agent) {
                            navPath.append(direct.id)
                        }
                    }
                }
            }
            .sheet(isPresented: $showGlobalSearch) {
                GlobalSearchSheet { chatId, msgId in
                    showGlobalSearch = false
                    store.jumpToChat(chatId, messageId: msgId)
                }
            }
            .confirmationDialog(
                l.t("Gesprek verwijderen? Alle berichten verdwijnen.", "Delete chat? All messages will be removed."),
                isPresented: Binding(
                    get: { confirmDeleteChat != nil },
                    set: { if !$0 { confirmDeleteChat = nil } }
                ),
                titleVisibility: .visible
            ) {
                if let chat = confirmDeleteChat {
                    Button(l.t("Verwijderen", "Delete"), role: .destructive) {
                        Task { _ = await store.deleteChat(chat.id) }
                    }
                }
                Button(l.t("Annuleer", "Cancel"), role: .cancel) {}
            }
        }
    }

    private func sectionHeader(title: String, addAction: (() -> Void)?) -> some View {
        HStack {
            Text(title)
            Spacer()
            if let addAction {
                Button(action: addAction) {
                    Image(systemName: "plus")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(TalthoPalette.copper)
                }
            }
        }
    }
}

private struct ChatRow: View {
    @EnvironmentObject private var store: AppStore
    let chat: Chat

    private var l: L10n { store.l10n }

    var body: some View {
        let firstAgent = chat.members.first.flatMap { store.agent(for: $0) }
        let working = store.isWorking(chatId: chat.id)
        let pendingQuestions = store.questions(for: chat.id).count

        let subtitle: String = {
            if pendingQuestions > 0 { return l.t("Wacht op jou", "Waits for you") }
            if working { return l.t("Is bezig", "Is working") }
            if !chat.last.isEmpty { return chat.last }
            if chat.kind == .direct, let role = firstAgent?.role, !role.isEmpty { return role }
            let names = chat.members.compactMap { store.agent(for: $0)?.name }.joined(separator: ", ")
            return names.isEmpty ? l.t("Nog geen berichten", "No messages yet") : names
        }()

        HStack(spacing: 12) {
            if chat.kind == .thread {
                ZStack {
                    Circle()
                        .fill(TalthoPalette.surface2)
                        .frame(width: 34, height: 34)
                    Image(systemName: "arrow.turn.down.right")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(TalthoPalette.soft)
                }
            } else if let firstAgent {
                AgentFaceView(agent: firstAgent, size: 40, busy: working)
            } else {
                ZStack {
                    Circle()
                        .fill(TalthoPalette.copper.opacity(0.18))
                        .frame(width: 40, height: 40)
                    Image(systemName: chat.kind == .room ? "person.2.fill" : "sparkles")
                        .foregroundStyle(TalthoPalette.copper)
                }
            }

            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(store.chatTitle(chat))
                        .font(.body.weight(.semibold))
                        .foregroundStyle(TalthoPalette.ink)
                        .lineLimit(1)
                    if working {
                        ProgressView().controlSize(.mini)
                    }
                    Spacer()
                    if chat.at > 0 {
                        Text(TalthoFormat.relativeTime(chat.at, locale: l.locale))
                            .font(.caption2)
                            .foregroundStyle(TalthoPalette.faint)
                    }
                }

                HStack(spacing: 6) {
                    Text(subtitle)
                        .font(.subheadline)
                        .foregroundStyle(pendingQuestions > 0 ? TalthoPalette.warn : TalthoPalette.soft)
                        .lineLimit(1)
                    Spacer()
                    if pendingQuestions > 0 {
                        Text("\(pendingQuestions)")
                            .font(.caption2.weight(.bold))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(TalthoPalette.warn)
                            .foregroundStyle(TalthoPalette.onAccent)
                            .clipShape(Capsule())
                    }
                    if chat.unread > 0 {
                        Text("\(min(chat.unread, 99))")
                            .font(.caption2.weight(.bold))
                            .padding(.horizontal, 7)
                            .padding(.vertical, 2)
                            .background(TalthoPalette.copper)
                            .foregroundStyle(TalthoPalette.onAccent)
                            .clipShape(Capsule())
                    }
                }
            }
        }
        .padding(.vertical, 3)
    }
}

private struct FirstStepsCard: View {
    @EnvironmentObject private var store: AppStore
    let onNewAgent: () -> Void

    private var l: L10n { store.l10n }
    private var hasConnectedAI: Bool {
        store.accounts.contains { $0.status == .connected }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(l.t("Welkom bij Taltho", "Welcome to Taltho"))
                .font(.headline)
                .foregroundStyle(TalthoPalette.ink)
            Text(hasConnectedAI
                 ? l.t("Je AI is gekoppeld. Maak nu je eerste agent aan om te beginnen.",
                       "Your AI is connected. Create your first agent to get started.")
                 : l.t("Koppel eerst een AI-account onder Werkplek > AI-accounts en maak daarna je eerste agent.",
                       "Connect an AI account under Workspace > AI accounts, then create your first agent."))
                .font(.subheadline)
                .foregroundStyle(TalthoPalette.soft)
            Button {
                onNewAgent()
            } label: {
                Text(l.t("Nieuwe agent maken", "Create new agent"))
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    .background(TalthoPalette.copper)
                    .foregroundStyle(TalthoPalette.onAccent)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
        }
        .padding(.vertical, 8)
    }
}

struct GlobalSearchSheet: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss
    let onSelect: (String, String) -> Void

    @State private var query: String = ""
    @State private var results: [FoundMessage] = []
    @State private var searched: Bool = false
    @State private var searchTask: Task<Void, Never>?

    private var l: L10n { store.l10n }

    var body: some View {
        NavigationStack {
            List {
                if searched && results.isEmpty {
                    Text(l.t("Niets gevonden.", "Nothing found."))
                        .foregroundStyle(TalthoPalette.faint)
                        .listRowBackground(TalthoPalette.raised)
                }
                ForEach(results) { item in
                    Button {
                        onSelect(item.chat, item.message)
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(headerText(for: item))
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(TalthoPalette.copper)
                                Spacer()
                                Text(TalthoFormat.relativeTime(item.at, locale: l.locale))
                                    .font(.caption2)
                                    .foregroundStyle(TalthoPalette.faint)
                            }
                            Text(item.text)
                                .font(.subheadline)
                                .foregroundStyle(TalthoPalette.ink)
                                .lineLimit(3)
                        }
                        .padding(.vertical, 4)
                    }
                    .listRowBackground(TalthoPalette.raised)
                }
            }
            .scrollContentBackground(.hidden)
            .background(TalthoPalette.bg.ignoresSafeArea())
            .navigationTitle(l.t("Zoeken in berichten", "Search messages"))
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: l.t("Zoek in alle berichten", "Search all messages"))
            .onChange(of: query) { _, value in
                searchTask?.cancel()
                let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
                if trimmed.count < 2 {
                    results = []
                    searched = false
                    return
                }
                searchTask = Task {
                    try? await Task.sleep(nanoseconds: 180_000_000)
                    guard !Task.isCancelled else { return }
                    let found = await store.searchMessages(trimmed)
                    guard !Task.isCancelled else { return }
                    results = found
                    searched = true
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(l.t("Sluiten", "Close")) { dismiss() }
                }
            }
        }
    }

    private func headerText(for item: FoundMessage) -> String {
        let who: String
        switch item.author {
        case .owner: who = l.t("Jij", "You")
        case .agent(let id): who = store.agent(for: id)?.name ?? "Agent"
        case .taltho: who = "Taltho"
        }
        let place = store.chat(for: item.chat).map { store.chatTitle($0) } ?? ""
        return place.isEmpty || place == who ? who : "\(who), \(place)"
    }
}
