// Hearthlight Obsidian (dark) and Warm Alabaster (light) tokens, agent faces, formatters and Dutch/English copy.

import SwiftUI
import UIKit

enum AppLanguage: String, CaseIterable, Identifiable {
    case nl
    case en
    var id: String { rawValue }
    var label: String {
        switch self {
        case .nl: return "Nederlands"
        case .en: return "English"
        }
    }
}

enum AppTheme: String, CaseIterable, Identifiable {
    case system
    case dark
    case light
    var id: String { rawValue }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .dark: return .dark
        case .light: return .light
        }
    }
}

struct AgentColorChoice: Identifiable, Hashable {
    let hex: String
    let nl: String
    let en: String
    var id: String { hex }
}

enum TalthoPalette {
    static let bg = adaptive(light: 0xF7F3EC, dark: 0x131116)
    static let bgSea = adaptive(light: 0xEDF4F4, dark: 0x11171A)
    static let bgAmber = adaptive(light: 0xF8F0E3, dark: 0x1A1410)
    static let side = adaptive(light: 0xEFEAE0, dark: 0x19161D)
    static let raised = adaptive(light: 0xFFFFFF, dark: 0x211D27)
    static let surface2 = adaptive(light: 0xF3EEE5, dark: 0x292431)
    static let bubble = adaptive(light: 0xEBE2D5, dark: 0x2B2333)
    static let line = adaptive(light: 0xDDD4C5, dark: 0x322B3B)
    static let edge = adaptive(light: 0x8C8071, dark: 0x746B82)
    static let ink = adaptive(light: 0x1E1A21, dark: 0xF3EDE3)
    static let soft = adaptive(light: 0x4A424D, dark: 0xC8BFB2)
    static let faint = adaptive(light: 0x655C67, dark: 0x9B9188)
    static let copper = adaptive(light: 0xA34F1E, dark: 0xE39D5C)
    static let onAccent = adaptive(light: 0xFFFAF4, dark: 0x161112)
    static let ok = adaptive(light: 0x1E6B48, dark: 0x78C99A)
    static let warn = adaptive(light: 0x8C4A0D, dark: 0xF0B36B)
    static let bad = adaptive(light: 0xB33428, dark: 0xEB7A70)

    /// Official 10 agent colors from web/src/face.rs.
    static let agentColors: [AgentColorChoice] = [
        AgentColorChoice(hex: "#e5675c", nl: "Rood", en: "Red"),
        AgentColorChoice(hex: "#e08a3c", nl: "Oranje", en: "Orange"),
        AgentColorChoice(hex: "#c9a227", nl: "Geel", en: "Yellow"),
        AgentColorChoice(hex: "#6fae4f", nl: "Groen", en: "Green"),
        AgentColorChoice(hex: "#38a889", nl: "Zeegroen", en: "Teal"),
        AgentColorChoice(hex: "#3d9fd1", nl: "Blauw", en: "Blue"),
        AgentColorChoice(hex: "#6c86ea", nl: "Korenblauw", en: "Cornflower"),
        AgentColorChoice(hex: "#9a75e6", nl: "Paars", en: "Purple"),
        AgentColorChoice(hex: "#cf6bc4", nl: "Roze", en: "Pink"),
        AgentColorChoice(hex: "#8b8f98", nl: "Grijs", en: "Grey"),
    ]

    static func chatBackground(for key: String) -> Color {
        switch key {
        case "sea": return bgSea
        case "amber": return bgAmber
        default: return bg
        }
    }

    static func adaptive(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(
                red: CGFloat((hex >> 16) & 0xFF) / 255.0,
                green: CGFloat((hex >> 8) & 0xFF) / 255.0,
                blue: CGFloat(hex & 0xFF) / 255.0,
                alpha: 1.0
            )
        })
    }

    static func fromHex(_ raw: String, fallback: Color = TalthoPalette.copper) -> Color {
        let clean = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "#", with: "")
        guard clean.count == 6, let value = UInt32(clean, radix: 16) else {
            return fallback
        }
        return Color(
            red: Double((value >> 16) & 0xFF) / 255.0,
            green: Double((value >> 8) & 0xFF) / 255.0,
            blue: Double(value & 0xFF) / 255.0
        )
    }

    static func defaultAgentHex(for id: String) -> String {
        var h: UInt32 = 0x811c_9dc5
        for b in id.utf8 {
            h = (h ^ UInt32(b)) &* 0x0100_0193
        }
        h = h &* 1_664_525 &+ 1_013_904_223
        let idx = Int((h >> 16) % UInt32(agentColors.count - 1))
        return agentColors[idx].hex
    }
}

struct L10n {
    let lang: AppLanguage
    func t(_ nl: String, _ en: String) -> String {
        lang == .nl ? nl : en
    }

    var locale: Locale {
        Locale(identifier: lang == .nl ? "nl_NL" : "en_US")
    }
}

enum TalthoFormat {
    static func bytes(_ count: UInt64) -> String {
        ByteCountFormatter.string(fromByteCount: Int64(min(count, UInt64(Int64.max))), countStyle: .binary)
    }

    static func number(_ value: UInt64, locale: Locale = .current) -> String {
        let nf = NumberFormatter()
        nf.numberStyle = .decimal
        nf.locale = locale
        return nf.string(from: NSNumber(value: value)) ?? "\(value)"
    }

    static func number(_ value: UInt32, locale: Locale = .current) -> String {
        number(UInt64(value), locale: locale)
    }

    static func relativeTime(_ ms: Int64, locale: Locale = .current) -> String {
        guard ms > 0 else { return "" }
        let date = Date(timeIntervalSince1970: Double(ms) / 1000.0)
        let formatter = RelativeDateTimeFormatter()
        formatter.locale = locale
        formatter.unitsStyle = .abbreviated
        return formatter.localizedString(for: date, relativeTo: Date())
    }

    static func clock(_ ms: Int64, timeZoneId: String = "") -> String {
        guard ms > 0 else { return "" }
        let date = Date(timeIntervalSince1970: Double(ms) / 1000.0)
        let df = DateFormatter()
        df.dateFormat = "HH:mm"
        if !timeZoneId.isEmpty, let tz = TimeZone(identifier: timeZoneId) {
            df.timeZone = tz
        }
        return df.string(from: date)
    }

    static func moment(_ ms: Int64, timeZoneId: String = "", locale: Locale = .current) -> String {
        guard ms > 0 else { return "" }
        let date = Date(timeIntervalSince1970: Double(ms) / 1000.0)
        let df = DateFormatter()
        df.locale = locale
        df.dateStyle = .medium
        df.timeStyle = .short
        if !timeZoneId.isEmpty, let tz = TimeZone(identifier: timeZoneId) {
            df.timeZone = tz
        }
        return df.string(from: date)
    }

    static func dayName(_ ms: Int64, l: L10n) -> String {
        guard ms > 0 else { return "" }
        let date = Date(timeIntervalSince1970: Double(ms) / 1000.0)
        let cal = Calendar.current
        if cal.isDateInToday(date) { return l.t("Vandaag", "Today") }
        if cal.isDateInYesterday(date) { return l.t("Gisteren", "Yesterday") }
        let df = DateFormatter()
        df.locale = l.locale
        df.dateStyle = .medium
        df.timeStyle = .none
        return df.string(from: date)
    }

    static func sameDay(_ lhsMs: Int64, _ rhsMs: Int64) -> Bool {
        let a = Date(timeIntervalSince1970: Double(lhsMs) / 1000.0)
        let b = Date(timeIntervalSince1970: Double(rhsMs) / 1000.0)
        return Calendar.current.isDate(a, inSameDayAs: b)
    }
}

/// Deterministic stylized face avatar matching web/src/face.rs.
struct AgentFaceView: View {
    let agent: Agent
    var size: CGFloat = 38
    var busy: Bool = false

    private var fillColor: Color {
        let hex = agent.color.isEmpty ? TalthoPalette.defaultAgentHex(for: agent.id) : agent.color
        return TalthoPalette.fromHex(hex)
    }

    private var shapeIndex: Int {
        var h: UInt32 = 0x811c_9dc5
        for b in agent.id.utf8 { h = (h ^ UInt32(b)) &* 0x0100_0193 }
        return Int(h % 3)
    }

    var body: some View {
        ZStack {
            Group {
                switch shapeIndex {
                case 0:
                    Circle().fill(fillColor)
                case 1:
                    RoundedRectangle(cornerRadius: size * 0.30, style: .continuous).fill(fillColor)
                default:
                    RoundedRectangle(cornerRadius: size * 0.42, style: .continuous).fill(fillColor)
                }
            }
            .frame(width: size, height: size)

            VStack(spacing: size * 0.08) {
                HStack(spacing: size * 0.18) {
                    Capsule()
                        .fill(Color.black.opacity(0.75))
                        .frame(width: size * 0.11, height: size * (busy ? 0.16 : 0.13))
                    Capsule()
                        .fill(Color.black.opacity(0.75))
                        .frame(width: size * 0.11, height: size * (busy ? 0.16 : 0.13))
                }
                Capsule()
                    .fill(Color.black.opacity(0.65))
                    .frame(width: size * 0.24, height: size * 0.065)
            }
        }
        .overlay(
            Group {
                if busy {
                    Circle()
                        .stroke(TalthoPalette.ink.opacity(0.55), lineWidth: 2)
                        .frame(width: size + 4, height: size + 4)
                }
            }
        )
        .accessibilityHidden(true)
    }
}

struct ToastBanner: View {
    let message: String
    let isError: Bool
    let onDismiss: () -> Void

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: isError ? "exclamationmark.triangle.fill" : "checkmark.circle.fill")
                .foregroundStyle(isError ? TalthoPalette.bad : TalthoPalette.ok)
            Text(message)
                .font(.footnote.weight(.medium))
                .foregroundStyle(TalthoPalette.ink)
                .lineLimit(3)
            Spacer(minLength: 4)
            Button {
                onDismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(TalthoPalette.faint)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(TalthoPalette.raised)
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .stroke((isError ? TalthoPalette.bad : TalthoPalette.ok).opacity(0.5), lineWidth: 1)
        )
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .shadow(color: Color.black.opacity(0.22), radius: 8, y: 4)
        .padding(.horizontal, 16)
    }
}
