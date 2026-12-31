// Workspace hub giving one-tap access to Routines, Memory, Skills, AI Accounts, Vault, Files and SSH.

import SwiftUI

struct WorkspaceView: View {
    @EnvironmentObject private var store: AppStore
    let onOpenChat: (String) -> Void
    let onOpenNewAgent: () -> Void

    private var l: L10n { store.l10n }

    var body: some View {
        NavigationStack {
            List {
                Section(l.t("Automatisering en kennis", "Automation and knowledge")) {
                    NavigationLink {
                        RoutinesView(onOpenChat: onOpenChat)
                    } label: {
                        workspaceRow(
                            title: "Routines",
                            subtitle: l.t("Taken op vaste tijden of via webhook", "Tasks on a schedule or via webhook"),
                            icon: "clock.arrow.2.circlepath",
                            badge: store.routines.isEmpty ? nil : "\(store.routines.count)"
                        )
                    }
                    .listRowBackground(TalthoPalette.raised)

                    NavigationLink {
                        MemoryView()
                    } label: {
                        workspaceRow(
                            title: l.t("Geheugen", "Memory"),
                            subtitle: l.t("Wat agents over chats heen onthouden", "What agents remember across chats"),
                            icon: "bookmark.fill",
                            badge: nil
                        )
                    }
                    .listRowBackground(TalthoPalette.raised)

                    NavigationLink {
                        SkillsView()
                    } label: {
                        workspaceRow(
                            title: "Skills",
                            subtitle: l.t("Werkwijzen, voorstellen en bibliotheek", "Ways of working, suggestions and library"),
                            icon: "doc.text.magnifyingglass",
                            badge: store.skillProposals.isEmpty
                                ? (store.skills.isEmpty ? nil : "\(store.skills.count)")
                                : "+\(store.skillProposals.count)",
                            highlightBadge: !store.skillProposals.isEmpty
                        )
                    }
                    .listRowBackground(TalthoPalette.raised)
                }

                Section(l.t("Koppelingen en gegevens", "Connections and data")) {
                    NavigationLink {
                        AccountsView(onOpenNewAgent: onOpenNewAgent)
                    } label: {
                        let connected = store.accounts.filter { $0.status == .connected }.count
                        workspaceRow(
                            title: l.t("AI-accounts", "AI accounts"),
                            subtitle: l.t("Claude, Codex, Antigravity, OpenCode, Qwen", "Claude, Codex, Antigravity, OpenCode, Qwen"),
                            icon: "key.fill",
                            badge: store.accounts.isEmpty ? nil : "\(connected)/\(store.accounts.count)"
                        )
                    }
                    .listRowBackground(TalthoPalette.raised)

                    NavigationLink {
                        VaultView()
                    } label: {
                        workspaceRow(
                            title: l.t("Kluis", "Vault"),
                            subtitle: l.t("Logins, kaarten, contacten, API-sleutels, TOTP", "Logins, cards, contacts, API keys, TOTP"),
                            icon: "lock.shield.fill",
                            badge: store.settings.vault_count > 0 ? "\(store.settings.vault_count)" : nil
                        )
                    }
                    .listRowBackground(TalthoPalette.raised)

                    NavigationLink {
                        FilesView(onOpenChat: onOpenChat)
                    } label: {
                        workspaceRow(
                            title: l.t("Bestanden", "Files"),
                            subtitle: l.t("Alle geüploade bijlagen, zoeken en voorbeeld", "All uploaded attachments, search and preview"),
                            icon: "folder.fill",
                            badge: nil
                        )
                    }
                    .listRowBackground(TalthoPalette.raised)

                    NavigationLink {
                        SshView()
                    } label: {
                        workspaceRow(
                            title: "SSH",
                            subtitle: l.t("Agentsleutels, servers en verbindingstest", "Agent keys, servers and connection test"),
                            icon: "terminal.fill",
                            badge: store.sshServers.isEmpty ? nil : "\(store.sshServers.count)"
                        )
                    }
                    .listRowBackground(TalthoPalette.raised)
                }
            }
            .scrollContentBackground(.hidden)
            .background(TalthoPalette.bg.ignoresSafeArea())
            .navigationTitle(l.t("Werkplek", "Workspace"))
            .modifier(SheetClose())
            .refreshable {
                await store.refreshStart()
                await store.loadAccounts()
                await store.loadSshServers()
                await store.loadSkills()
            }
        }
    }

    private func workspaceRow(title: String, subtitle: String, icon: String, badge: String?, highlightBadge: Bool = false) -> some View {
        HStack(spacing: 12) {
            ZStack {
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(TalthoPalette.surface2)
                    .frame(width: 36, height: 36)
                Image(systemName: icon)
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(TalthoPalette.ink)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.body.weight(.semibold))
                    .foregroundStyle(TalthoPalette.ink)
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(TalthoPalette.soft)
                    .lineLimit(1)
            }
            Spacer()
            if let badge {
                Text(badge)
                    .font(.caption2.weight(.bold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(highlightBadge ? TalthoPalette.accentFill : TalthoPalette.surface2)
                    .foregroundStyle(highlightBadge ? TalthoPalette.onAccent : TalthoPalette.soft)
                    .clipShape(Capsule())
            }
        }
        .padding(.vertical, 4)
    }
}
