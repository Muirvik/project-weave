// Complete AI Accounts management: Claude, Codex, Antigravity, OpenCode, Qwen & Qwen Token Plan (OAuth login & API key).

import SwiftUI
import UIKit

struct AccountsView: View {
    @EnvironmentObject private var store: AppStore
    let onOpenNewAgent: () -> Void

    @State private var addingService: AIService?
    @State private var showServiceChooser: Bool = false
    @State private var confirmDelete: Account?

    private var l: L10n { store.l10n }

    var body: some View {
        List {
            Section {
                Text(l.t(
                    "Hier koppel je de AI's die je agents gebruiken, zoals Claude of Codex. Een account is geen agent: je kiest het daarna bij een agent.",
                    "Here you connect the AIs that your agents use, such as Claude or Codex. An account is not an agent: you choose it for an agent afterwards."
                ))
                .font(.footnote)
                .foregroundStyle(TalthoPalette.soft)

                Button {
                    showServiceChooser = true
                } label: {
                    Label(l.t("AI koppelen", "Connect an AI"), systemImage: "plus.circle.fill")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(TalthoPalette.copper)
                }
            }
            .listRowBackground(TalthoPalette.raised)

            if store.accounts.isEmpty {
                Section(l.t("Welke AI wil je koppelen?", "Which AI do you want to connect?")) {
                    ForEach(AIService.allCases) { service in
                        Button {
                            addingService = service
                        } label: {
                            HStack {
                                Text(service.title).foregroundStyle(TalthoPalette.ink)
                                Spacer()
                                Image(systemName: "chevron.right").font(.caption).foregroundStyle(TalthoPalette.faint)
                            }
                        }
                        .listRowBackground(TalthoPalette.raised)
                    }
                }
            } else {
                Section(l.t("Gekoppelde accounts", "Connected accounts")) {
                    ForEach(store.accounts) { account in
                        AccountRowView(
                            account: account,
                            onMakeAgent: {
                                store.preferredAccountForNewAgent = account.id
                                onOpenNewAgent()
                            },
                            onDisconnect: {
                                confirmDelete = account
                            }
                        )
                        .listRowBackground(TalthoPalette.raised)
                    }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(TalthoPalette.bg.ignoresSafeArea())
        .navigationTitle(l.t("AI-accounts", "AI accounts"))
        .task { await store.loadAccounts() }
        .refreshable { await store.loadAccounts() }
        .confirmationDialog(
            l.t("Welke AI wil je koppelen?", "Which AI do you want to connect?"),
            isPresented: $showServiceChooser,
            titleVisibility: .visible
        ) {
            ForEach(AIService.allCases) { service in
                Button(service.title) { addingService = service }
            }
            Button(l.t("Annuleer", "Cancel"), role: .cancel) {}
        }
        .sheet(item: $addingService) { service in
            AddAccountSheet(service: service) {
                addingService = nil
            }
        }
        .confirmationDialog(
            l.t("Account loskoppelen?", "Disconnect this account?"),
            isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }),
            titleVisibility: .visible
        ) {
            if let acc = confirmDelete {
                Button(l.t("Loskoppelen", "Disconnect"), role: .destructive) {
                    Task {
                        _ = await store.runAction(.deleteAccount(id: acc.id), successToast: l.t("Losgekoppeld", "Disconnected"))
                    }
                }
            }
            Button(l.t("Annuleer", "Cancel"), role: .cancel) {}
        }
    }
}

private struct AccountRowView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.openURL) private var openURL

    let account: Account
    let onMakeAgent: () -> Void
    let onDisconnect: () -> Void

    @State private var codeInput: String = ""
    @State private var renaming: Bool = false
    @State private var newName: String = ""
    @State private var busy: Bool = false

    private var l: L10n { store.l10n }
    private var isPendingLogin: Bool { account.status == .pending && account.kind == .login }
    private var isLoginProblem: Bool { account.status == .problem && account.kind == .login }
    private var usedByAgents: [String] {
        store.agents.filter { $0.account == account.id }.map(\.name)
    }

    private var statusColor: Color {
        switch account.status {
        case .connected: return TalthoPalette.ok
        case .pending: return TalthoPalette.warn
        case .problem: return TalthoPalette.bad
        }
    }

    private var statusLabel: String {
        switch account.status {
        case .connected: return l.t("Verbonden", "Connected")
        case .pending: return l.t("Bezig met inloggen", "Logging in")
        case .problem: return l.t("Er is een probleem", "There is a problem")
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                if renaming {
                    TextField(l.t("Naam", "Name"), text: $newName)
                        .textFieldStyle(.roundedBorder)
                    Button(l.t("Bewaar", "Save")) {
                        Task {
                            busy = true
                            defer { busy = false }
                            let trimmed = newName.trimmingCharacters(in: .whitespacesAndNewlines)
                            if !trimmed.isEmpty,
                               await store.runAction(.renameAccount(id: account.id, name: trimmed), successToast: l.t("Naam aangepast", "Name changed")) != nil {
                                renaming = false
                            }
                        }
                    }
                    .disabled(busy)
                    Button(l.t("Annuleer", "Cancel")) { renaming = false }
                        .foregroundStyle(TalthoPalette.faint)
                } else {
                    Text(account.name).font(.headline)
                    Spacer()
                    HStack(spacing: 5) {
                        Circle().fill(statusColor).frame(width: 8, height: 8)
                        Text(statusLabel).font(.caption.weight(.medium)).foregroundStyle(statusColor)
                    }
                }
            }

            if account.name != account.service.title {
                Text(account.service.title).font(.caption).foregroundStyle(TalthoPalette.faint)
            }
            if account.kind == .key {
                Text(l.t("Sleutel bewaard in de kluis", "Key kept in the vault"))
                    .font(.caption).foregroundStyle(TalthoPalette.faint)
                if !account.provider.isEmpty { Text("\(l.t("Aanbieder", "Provider")): \(account.provider)").font(.caption2).foregroundStyle(TalthoPalette.faint) }
                if !account.base_url.isEmpty { Text("\(l.t("Adres", "Address")): \(account.base_url)").font(.caption2).foregroundStyle(TalthoPalette.faint) }
                if !account.model.isEmpty { Text("Model: \(account.model)").font(.caption2).foregroundStyle(TalthoPalette.faint) }
            }
            if !account.problem.isEmpty {
                Text(account.problem).font(.caption).foregroundStyle(TalthoPalette.bad)
            }
            if !account.note.isEmpty {
                Text(account.note).font(.caption).foregroundStyle(TalthoPalette.soft)
            }
            if account.status == .connected {
                Text(usedByAgents.isEmpty
                     ? l.t("Nog geen agent gebruikt dit account.", "No agent uses this account yet.")
                     : "\(l.t("Gebruikt door", "Used by")) \(usedByAgents.joined(separator: ", "))")
                    .font(.caption)
                    .foregroundStyle(TalthoPalette.faint)
            }

            if !account.detail.isEmpty {
                if let url = TalthoHelpers.loginLink(in: account.detail) {
                    Button {
                        openURL(url)
                    } label: {
                        Label(l.t("Inlogpagina openen", "Open sign-in page"), systemImage: "safari")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(TalthoPalette.copper)
                }
                if let code = TalthoHelpers.loginCode(in: account.detail) {
                    HStack {
                        Text(code)
                            .font(.system(.title3, design: .monospaced).weight(.bold))
                            .foregroundStyle(TalthoPalette.ink)
                        Spacer()
                        Button(l.t("Kopieer", "Copy")) {
                            UIPasteboard.general.string = code
                            store.showToast(l.t("Gekopieerd", "Copied"))
                        }
                        .buttonStyle(.bordered)
                    }
                    .padding(10)
                    .background(TalthoPalette.surface2)
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                }
                if isPendingLogin && account.service.wantsCode {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(l.t("Log in op de inlogpagina en plak daarna hier de code:",
                                 "Sign in on the sign-in page, then paste the code here:"))
                            .font(.caption)
                            .foregroundStyle(TalthoPalette.soft)
                        HStack {
                            TextField(l.t("Code uit de browser", "Code from browser"), text: $codeInput)
                                .textFieldStyle(.roundedBorder)
                                .autocorrectionDisabled()
                                .textInputAutocapitalization(.never)
                            Button(l.t("Verstuur", "Send")) {
                                Task {
                                    busy = true
                                    defer { busy = false }
                                    let val = codeInput.trimmingCharacters(in: .whitespacesAndNewlines)
                                    if !val.isEmpty, await store.runAction(.accountCode(id: account.id, code: val)) != nil {
                                        codeInput = ""
                                    }
                                }
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(TalthoPalette.copper)
                            .disabled(busy || codeInput.trimmingCharacters(in: .whitespaces).isEmpty)
                        }
                    }
                }
                DisclosureGroup(l.t("Ruwe uitvoer", "Raw output")) {
                    Text(account.detail)
                        .font(.system(.caption2, design: .monospaced))
                        .foregroundStyle(TalthoPalette.faint)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .font(.caption)
            }

            HStack(spacing: 10) {
                if isPendingLogin || isLoginProblem {
                    Button(l.t("Opnieuw", "Retry")) {
                        Task {
                            busy = true
                            defer { busy = false }
                            _ = await store.runAction(.retryAccount(id: account.id))
                        }
                    }
                    .disabled(busy)
                }
                if isPendingLogin {
                    Button(l.t("Annuleren", "Cancel"), role: .destructive) {
                        Task {
                            busy = true
                            defer { busy = false }
                            if await store.runAction(.cancelAccount(id: account.id)) != nil {
                                await store.loadAccounts()
                            }
                        }
                    }
                    .disabled(busy)
                } else {
                    if account.status == .connected && usedByAgents.isEmpty {
                        Button(l.t("Maak agent", "Make agent")) { onMakeAgent() }
                            .foregroundStyle(TalthoPalette.copper)
                    }
                    Button(l.t("Naam", "Rename")) {
                        newName = account.name
                        renaming = true
                    }
                    Button(l.t("Controleer", "Check")) {
                        Task {
                            busy = true
                            defer { busy = false }
                            _ = await store.runAction(.checkAccount(id: account.id), successToast: l.t("Gecontroleerd", "Checked"))
                        }
                    }
                    .disabled(busy)
                    Spacer()
                    Button(l.t("Loskoppelen", "Disconnect"), role: .destructive) {
                        onDisconnect()
                    }
                }
            }
            .font(.caption.weight(.semibold))
        }
        .padding(.vertical, 6)
    }
}

private struct AddAccountSheet: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss

    let service: AIService
    let onDone: () -> Void

    @State private var apiKey: String = ""
    @State private var baseUrl: String = ""
    @State private var model: String = ""
    @State private var provider: String = "openai"
    @State private var busy: Bool = false

    private var l: L10n { store.l10n }

    var body: some View {
        NavigationStack {
            Form {
                if service.canLogin {
                    Section(l.t("Inloggen met account", "Sign in with account")) {
                        Text(l.t("Je logt in met je eigen account bij deze AI. Taltho laat direct de inloglink en code zien.",
                                 "Sign in with your own account for this AI. Taltho shows the sign-in link and code right away."))
                            .font(.caption)
                            .foregroundStyle(TalthoPalette.soft)
                        Button {
                            startLogin()
                        } label: {
                            HStack {
                                Spacer()
                                if busy { ProgressView().tint(TalthoPalette.onAccent) }
                                Text(l.t("Inloggen starten", "Start sign-in")).fontWeight(.semibold)
                                Spacer()
                            }
                            .padding(.vertical, 6)
                        }
                        .listRowBackground(TalthoPalette.copper)
                        .foregroundStyle(TalthoPalette.onAccent)
                        .disabled(busy)
                    }
                }

                Section(service.canLogin ? l.t("Of gebruik een API-sleutel", "Or use an API key") : l.t("Koppelen met API-sleutel", "Connect with API key")) {
                    SecureField(l.t("Sleutel (wordt nooit meer getoond)", "Key (never shown again)"), text: $apiKey)
                    if service == .opencode {
                        Picker(l.t("Aanbieder", "Provider"), selection: $provider) {
                            ForEach(TalthoHelpers.openCodeProviders, id: \.id) { item in
                                Text(item.name).tag(item.id)
                            }
                        }
                    }
                    if service == .qwen {
                        TextField(l.t("Adres van de dienst (https://...)", "Service address (https://...)"), text: $baseUrl)
                            .keyboardType(.URL)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        TextField("Model (qwen...)", text: $model)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    }
                    Button(l.t("Sleutel bewaren", "Save key")) {
                        saveKey()
                    }
                    .foregroundStyle(TalthoPalette.copper)
                    .disabled(busy || apiKey.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                .listRowBackground(TalthoPalette.raised)
            }
            .scrollContentBackground(.hidden)
            .background(TalthoPalette.bg.ignoresSafeArea())
            .navigationTitle("\(service.title) \(l.t("koppelen", "connect"))")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(l.t("Annuleer", "Cancel")) { dismiss() }
                }
            }
        }
    }

    private func startLogin() {
        busy = true
        let name = TalthoHelpers.freeAccountName(existing: store.accounts, service: service)
        Task {
            defer { busy = false }
            if await store.runAction(.startAccountLogin(service: service, name: name), successToast: l.t("Login gestart", "Login started")) != nil {
                await store.loadAccounts()
                onDone()
            }
        }
    }

    private func saveKey() {
        let trimmedKey = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        let trimmedUrl = baseUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        let trimmedModel = model.trimmingCharacters(in: .whitespacesAndNewlines)
        if service == .qwen && (trimmedUrl.isEmpty || trimmedModel.isEmpty) {
            store.showToast(l.t("Vul voor Qwen een adres en een model in.", "Enter an address and a model for Qwen."), isError: true)
            return
        }
        busy = true
        let name = TalthoHelpers.freeAccountName(existing: store.accounts, service: service)
        Task {
            defer { busy = false }
            if await store.runAction(.accountKey(service: service, name: name, key: trimmedKey, base_url: trimmedUrl, model: trimmedModel, provider: provider), successToast: l.t("Sleutel bewaard in de kluis", "Key kept in the vault")) != nil {
                await store.loadAccounts()
                onDone()
            }
        }
    }
}
