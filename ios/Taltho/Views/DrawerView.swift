// The menu beside everything: the screen moves aside and stays in sight. The same parts as Rail in web/src/side.rs.

import SwiftUI

enum AppSection: String, Identifiable, CaseIterable {
    case chats, agents, threads, email, planning, workflows, dashboard, marketplace, usage, library, computers, members
    case memory, skills, accounts, vault, ssh
    case settings, profile, device
    var id: String { rawValue }

    static let main: [AppSection] = [.chats, .agents, .threads, .email, .planning, .workflows, .dashboard, .marketplace, .usage, .library, .computers, .members]
    static let tools: [AppSection] = [.memory, .skills, .accounts, .vault, .ssh]

    var icon: String {
        switch self {
        case .chats: return "bubble.left.and.bubble.right"
        case .agents: return "face.smiling"
        case .threads: return "number"
        case .email: return "envelope"
        case .planning: return "calendar"
        case .workflows: return "arrow.triangle.branch"
        case .dashboard: return "square.grid.2x2"
        case .marketplace: return "storefront"
        case .usage: return "chart.bar"
        case .library: return "books.vertical"
        case .computers: return "display"
        case .members: return "person.2"
        case .memory: return "bookmark"
        case .skills: return "doc.text"
        case .accounts: return "key"
        case .vault: return "lock.shield"
        case .ssh: return "terminal"
        case .settings: return "gearshape"
        case .profile: return "person.crop.circle"
        case .device: return "iphone"
        }
    }

    func title(_ l: L10n) -> String {
        switch self {
        case .chats: return l.t("Gesprekken", "Chats")
        case .agents: return "Agents"
        case .threads: return "Threads"
        case .email: return "Email"
        case .planning: return l.t("Planning", "Schedule")
        case .workflows: return "Workflows"
        case .dashboard: return "Dashboard"
        case .marketplace: return l.t("Marktplaats", "Marketplace")
        case .usage: return l.t("Gebruik", "Usage")
        case .library: return l.t("Bibliotheek", "Library")
        case .computers: return "Computers"
        case .members: return l.t("Leden", "Members")
        case .memory: return l.t("Geheugen", "Memory")
        case .skills: return "Skills"
        case .accounts: return l.t("AI-accounts", "AI accounts")
        case .vault: return l.t("Kluis", "Vault")
        case .ssh: return "SSH"
        case .settings: return l.t("Instellingen", "Settings")
        case .profile: return l.t("Profiel", "Profile")
        case .device: return l.t("Apparaat en uitloggen", "Device and sign out")
        }
    }
}

/// The key at the top left of a part: it opens the menu, or closes the part beside the list.
struct SectionKey {
    let icon: String
    let isMenu: Bool
    let action: () -> Void
}

private struct SectionKeyPlace: EnvironmentKey { static let defaultValue: SectionKey? = nil }
extension EnvironmentValues {
    var sectionKey: SectionKey? {
        get { self[SectionKeyPlace.self] }
        set { self[SectionKeyPlace.self] = newValue }
    }
}

struct DrawerView: View {
    @EnvironmentObject private var store: AppStore
    let current: AppSection
    let choose: (AppSection) -> Void
    let search: () -> Void

    private var l: L10n { store.l10n }

    private func value(_ section: AppSection) -> String {
        switch section {
        case .planning:
            guard let next = store.nextRoutine else { return "" }
            return TalthoFormat.ahead(next, l: l, zone: store.serverZone)
        case .usage: return CostSlice.month(store.costs, locale: l.locale)
        case .members: return store.people > 0 ? "\(store.people)" : ""
        case .threads:
            let open = store.chats.filter { $0.kind == .thread && !$0.archived }.reduce(0) { $0 + Int($1.unread) }
            return open > 0 ? "\(open)" : ""
        case .skills: return store.skillProposals.isEmpty ? "" : "+\(store.skillProposals.count)"
        default: return ""
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            head.padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 12)
            ScrollView {
                VStack(spacing: 2) {
                    if store.isMember {
                        row(.chats)
                        row(.device)
                    } else {
                        Button(action: search) { line("magnifyingglass", l.t("Zoeken", "Search"), "", on: false) }.buttonStyle(.press)
                        ForEach(AppSection.main) { row($0) }
                        Rectangle().fill(TalthoPalette.line).frame(height: 1).padding(.horizontal, 12).padding(.vertical, 8)
                        ForEach(AppSection.tools) { row($0) }
                    }
                }
                .padding(.horizontal, 12)
                .padding(.bottom, 12)
            }
            .scrollIndicators(.hidden)
            foot
        }
        .background(TalthoPalette.side.ignoresSafeArea())
    }

    private var head: some View {
        HStack(spacing: 12) {
            ServerMark(size: 44)
                .overlay(alignment: .bottomTrailing) {
                    Circle()
                        .fill(store.connection == .connected ? TalthoPalette.ok : TalthoPalette.warn)
                        .frame(width: 12, height: 12)
                        .overlay(Circle().stroke(TalthoPalette.side, lineWidth: 2))
                }
            VStack(alignment: .leading, spacing: 1) {
                Text(store.serverDisplayName).font(.headline).foregroundStyle(TalthoPalette.ink)
                Text(status).font(.footnote).foregroundStyle(TalthoPalette.faint)
            }
            .lineLimit(1)
            .accessibilityElement(children: .combine)
            Spacer(minLength: 0)
            Button { choose(store.isMember ? .device : .settings) } label: { RoundKey(icon: "gearshape") }
                .accessibilityLabel(l.t("Instellingen", "Settings"))
        }
    }

    private var status: String {
        let line = store.connection == .connected ? l.t("Verbonden", "Connected") : l.t("Geen verbinding", "No connection")
        guard !store.isMember, store.people > 0 else { return line }
        return line + " · " + (store.people == 1 ? l.t("1 lid", "1 member") : "\(store.people) " + l.t("leden", "members"))
    }

    private func row(_ section: AppSection) -> some View {
        let on = section == current
        let side = value(section)
        return Button { choose(section) } label: { line(section.icon, section.title(l), side, on: on) }
            .buttonStyle(.press)
            .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func line(_ icon: String, _ name: String, _ side: String, on: Bool) -> some View {
        HStack(spacing: 14) {
            Image(systemName: icon).font(.system(size: 18)).frame(width: 26)
            Text(name).font(.body.weight(.medium)).lineLimit(1)
            Spacer(minLength: 8)
            Text(side).font(.footnote).monospacedDigit().foregroundStyle(TalthoPalette.faint).lineLimit(1)
        }
        .foregroundStyle(TalthoPalette.ink)
        .padding(.horizontal, 12)
        .frame(minHeight: 46)
        .background(on ? TalthoPalette.here : .clear, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .contentShape(Rectangle())
    }

    private var foot: some View {
        let name = store.isMember ? store.currentMember?.name ?? "" : store.ownerName
        return VStack(alignment: .leading, spacing: 8) {
            if !store.isMember { RingsKey { choose(.usage) } }
            Button { choose(store.isMember ? .device : .profile) } label: {
                HStack(spacing: 12) {
                    Text(name.prefix(1).uppercased())
                        .font(.headline)
                        .frame(width: 40, height: 40)
                        .background(TalthoPalette.here, in: Circle())
                    VStack(alignment: .leading, spacing: 1) {
                        Text(name).font(.subheadline.weight(.semibold))
                        Text(store.isMember ? l.t("Lid", "Member") : l.t("Eigenaar", "Owner")).font(.footnote).foregroundStyle(TalthoPalette.faint)
                    }
                    .lineLimit(1)
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(TalthoPalette.faint)
                }
                .foregroundStyle(TalthoPalette.ink)
                .contentShape(Rectangle())
            }
            .buttonStyle(.press)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .overlay(alignment: .top) { Rectangle().fill(TalthoPalette.line).frame(height: 1) }
    }
}

/// The logo of the server, or the first letter of its name.
struct ServerMark: View {
    @EnvironmentObject private var store: AppStore
    let size: CGFloat
    @State private var picture: UIImage?

    var body: some View {
        Group {
            if let picture {
                Image(uiImage: picture).resizable().scaledToFill()
            } else {
                Text(store.serverDisplayName.prefix(1).uppercased())
                    .font(.system(size: size * 0.45, weight: .semibold))
                    .foregroundStyle(TalthoPalette.mark)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(TalthoPalette.surface2)
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .accessibilityHidden(true)
        .task(id: store.settings.server.server_logo) {
            let id = store.settings.server.server_logo
            picture = id.isEmpty ? nil : await store.downloadImageById(id).flatMap(UIImage.init(data:))
        }
    }
}

/// One ring for each AI that reports its limits. Opens the usage.
struct RingsKey: View {
    @EnvironmentObject private var store: AppStore
    let open: () -> Void

    var body: some View {
        let rings = UsageRing.all(store.accounts)
        if !rings.isEmpty {
            Button(action: open) {
                HStack(spacing: 6) { ForEach(rings) { RingView(ring: $0) } }
                    .padding(.horizontal, 8)
                    .frame(minWidth: 44, minHeight: 44)
                    .background(TalthoPalette.surface2, in: Capsule())
                    .contentShape(Capsule())
            }
            .buttonStyle(.press)
            .accessibilityElement(children: .ignore)
            .accessibilityAddTraits(.isButton)
            .accessibilityLabel(store.l10n.t("Gebruik per AI", "Usage by AI"))
            .accessibilityValue(rings.map { "\($0.service.title) \(Int($0.used))%" }.joined(separator: ", "))
        }
    }
}

struct RingView: View {
    let ring: UsageRing
    var body: some View {
        let full = ring.used >= 90
        ZStack {
            Circle().stroke(TalthoPalette.line, lineWidth: 3)
            Circle()
                .trim(from: 0, to: ring.used / 100)
                .stroke(full ? TalthoPalette.bad : TalthoPalette.ok, style: StrokeStyle(lineWidth: 3, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text(ring.service.title.prefix(1)).font(.system(size: 11, weight: .semibold)).foregroundStyle(TalthoPalette.ink)
        }
        .frame(width: 26, height: 26)
    }
}
