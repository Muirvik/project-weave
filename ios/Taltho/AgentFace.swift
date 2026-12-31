// The faces of the agents: the same shapes, rhythm and accessories as web/src/face.rs.
// A test in web/src/face.rs compares the drawings, so change both files together.

import SwiftUI

extension Accessory {
    /// Dutch and English name.
    var names: (String, String) {
        switch self {
        case .none: return ("Geen", "None")
        case .glasses: return ("Bril", "Glasses")
        case .shades: return ("Zonnebril", "Sunglasses")
        case .headphones: return ("Koptelefoon", "Headphones")
        case .cap: return ("Pet", "Cap")
        case .beanie: return ("Muts", "Beanie")
        case .topHat: return ("Hoge hoed", "Top hat")
        case .crown: return ("Kroon", "Crown")
        case .wizard: return ("Tovenaarshoed", "Wizard hat")
        case .bowTie: return ("Vlinderdas", "Bow tie")
        case .flower: return ("Bloem", "Flower")
        }
    }

    /// These follow the eyes.
    var isOnEyes: Bool { self == .glasses || self == .shades }

    /// These need room above the head.
    var isHat: Bool {
        switch self {
        case .cap, .beanie, .topHat, .crown, .wizard: return true
        default: return false
        }
    }
}

enum FaceArt {
    /// One piece of an accessory: path, colour, line width (0 fills it) and opacity.
    struct Layer {
        let path: Path
        let color: Color
        let line: CGFloat
        let seen: Double

        init(_ d: String, _ color: String, _ line: CGFloat, _ seen: Double) {
            path = FaceArt.path(d)
            self.color = TalthoPalette.fromHex(color)
            self.line = line
            self.seen = seen
        }
    }

    static let ink = TalthoPalette.fromHex("#16131a")

    static let bodies: [Path] = [
        "M20 3C31 3 37 10 37 20S31 37 20 37 3 31 3 20 9 3 20 3Z",
        "M12 4H28C33 4 36 7 36 12V28C36 33 33 36 28 36H12C7 36 4 33 4 28V12C4 7 7 4 12 4Z",
        "M20 3C28 3 32 9 34 16S37 37 20 37 4 24 6 16 12 3 20 3Z",
        "M11 5C16 2 24 2 29 5S38 15 37 22 30 37 20 37 4 30 3 22 6 8 11 5Z",
        "M20 2L34 10C36 11 37 13 37 15V26C37 28 36 30 34 31L22 38C21 38 19 38 18 38L6 31C4 30 3 28 3 26V15C3 13 4 11 6 10Z",
        "M8 9C8 5 13 5 15 8 18 7 22 7 25 8 27 5 32 5 32 9 36 13 37 17 37 22 37 32 30 37 20 37S3 32 3 22C3 17 4 13 8 9Z",
    ].map(path)

    static let mouths: [Path] = [
        "M16 26Q20 29.5 24 26",
        "M17 26.5H23",
        "M17 26Q20 28 23.5 25.5",
        "M18 26C18 27.1 18.9 28 20 28S22 27.1 22 26Z",
    ].map(path)

    static let drawings: [Accessory: [Layer]] = Dictionary(
        uniqueKeysWithValues: Accessory.allCases.map { ($0, layers($0)) }
    )

    private static func layers(_ accessory: Accessory) -> [Layer] {
        switch accessory {
        case .none:
            return []
        case .glasses:
            return [
                Layer("M9 18.5C9 15.74 11.24 13.5 14 13.5S19 15.74 19 18.5 16.76 23.5 14 23.5 9 21.26 9 18.5ZM21 18.5C21 15.74 23.24 13.5 26 13.5S31 15.74 31 18.5 28.76 23.5 26 23.5 21 21.26 21 18.5Z", "#ffffff", 0.0, 0.24),
                Layer("M9 18.5C9 15.74 11.24 13.5 14 13.5S19 15.74 19 18.5 16.76 23.5 14 23.5 9 21.26 9 18.5ZM21 18.5C21 15.74 23.24 13.5 26 13.5S31 15.74 31 18.5 28.76 23.5 26 23.5 21 21.26 21 18.5ZM19 18Q20 17 21 18M9 17.5L4.5 16.5M31 17.5L35.5 16.5", "#16131a", 1.6, 1.0),
            ]
        case .shades:
            return [
                Layer("M7.5 14H19.2V18C19.2 21.5 17 23.5 13.8 23.5S7.5 21.3 7.5 17.5ZM20.8 14H32.5V17.5C32.5 21.3 29.4 23.5 26.2 23.5S20.8 21.5 20.8 18Z", "#16131a", 0.0, 1.0),
                Layer("M4.8 14.4H35.2", "#16131a", 2.0, 1.0),
                Layer("M10.5 17H14M23.8 17H27.3", "#ffffff", 1.4, 0.55),
            ]
        case .headphones:
            return [
                Layer("M4.5 18C4.5 7.5 11 .8 20 .8S35.5 7.5 35.5 18", "#5b6475", 2.8, 1.0),
                Layer("M.6 17.5C.6 15.5 2 14.5 3.8 14.5S7 15.5 7 17.5V23.5C7 25.5 5.6 26.5 3.8 26.5S.6 25.5 .6 23.5ZM33 17.5C33 15.5 34.4 14.5 36.2 14.5S39.4 15.5 39.4 17.5V23.5C39.4 25.5 38 26.5 36.2 26.5S33 25.5 33 23.5Z", "#aab4c5", 0.0, 1.0),
            ]
        case .cap:
            return [
                Layer("M18.6 -2H21.4V0H18.6Z", "#324b80", 0.0, 1.0),
                Layer("M6.8 11C6.8 3.5 12.3 -1 20 -1S33.2 3.5 33.2 11Z", "#4a68a8", 0.0, 1.0),
                Layer("M6.6 10H38C39.2 10 39.6 11.4 38.6 12.1 36.5 13.6 33 13.8 30 13.6L7 12.9C5 12.8 5 10 6.6 10Z", "#324b80", 0.0, 1.0),
            ]
        case .beanie:
            return [
                Layer("M16.8 -3C16.8 -4.77 18.23 -6.2 20 -6.2S23.2 -4.77 23.2 -3 21.77 0.2 20 0.2 16.8 -1.23 16.8 -3Z", "#e9dcc6", 0.0, 1.0),
                Layer("M6 11C6 3 11.6 -1.5 20 -1.5S34 3 34 11Z", "#4f7f6f", 0.0, 1.0),
                Layer("M6 8.6H34C35.4 8.6 36.2 9.6 36.2 11V11.8C36.2 13.2 35.4 14 34 14H6C4.6 14 3.8 13.2 3.8 11.8V11C3.8 9.6 4.6 8.6 6 8.6Z", "#e9dcc6", 0.0, 1.0),
            ]
        case .topHat:
            return [
                Layer("M12 9L11 -5.5H29L28 9Z", "#5a5169", 0.0, 1.0),
                Layer("M11.7 4H28.3L28 8.4H12Z", "#d9773a", 0.0, 1.0),
                Layer("M6 7.8H34C35.2 7.8 35.8 8.5 35.8 9.4S35.2 11 34 11H6C4.8 11 4.2 10.3 4.2 9.4S4.8 7.8 6 7.8Z", "#5a5169", 0.0, 1.0),
            ]
        case .crown:
            return [
                Layer("M8.6 10L6.8 -1.8 14 3.6 20 -4.8 26 3.6 33.2 -1.8 31.4 10Z", "#f2c14e", 0.0, 1.0),
                Layer("M8.1 6.8H31.9L31.4 10.4H8.6Z", "#c98a1b", 0.0, 1.0),
                Layer("M20 -.6L22 2.2 20 5 18 2.2Z", "#d6453d", 0.0, 1.0),
            ]
        case .wizard:
            return [
                Layer("M9 9C14 3.4 17.5 -2.6 23 -9 24 -3.6 27 3.4 31 9Z", "#6a55bd", 0.0, 1.0),
                Layer("M3 9.2C3 7.4 10.6 6.4 20 6.4S37 7.4 37 9.2 29.4 12.2 20 12.2 3 11 3 9.2Z", "#47368a", 0.0, 1.0),
                Layer("M21 -2.4L22 -.1 24.4 .1 22.6 1.7 23.1 4.1 21 2.8 18.9 4.1 19.4 1.7 17.6 .1 20 -.1Z", "#f2c14e", 0.0, 1.0),
            ]
        case .bowTie:
            return [
                Layer("M20 34L12.6 29.6C11.6 29 10.6 29.6 10.6 30.7V37.3C10.6 38.4 11.6 39 12.6 38.4L20 34 27.4 38.4C28.4 39 29.4 38.4 29.4 37.3V30.7C29.4 29.6 28.4 29 27.4 29.6Z", "#f3e3c3", 0.0, 1.0),
                Layer("M17.7 34C17.7 32.73 18.73 31.7 20 31.7S22.3 32.73 22.3 34 21.27 36.3 20 36.3 17.7 35.27 17.7 34Z", "#c98a1b", 0.0, 1.0),
            ]
        case .flower:
            return [
                Layer("M28.1 4.6C28.1 3 29.4 1.7 31 1.7S33.9 3 33.9 4.6 32.6 7.5 31 7.5 28.1 6.2 28.1 4.6ZM31.3 6.9C31.3 5.3 32.6 4 34.2 4S37.1 5.3 37.1 6.9 35.8 9.8 34.2 9.8 31.3 8.5 31.3 6.9ZM30.1 10.8C30.1 9.2 31.4 7.9 33 7.9S35.9 9.2 35.9 10.8 34.6 13.7 33 13.7 30.1 12.4 30.1 10.8ZM26.1 10.8C26.1 9.2 27.4 7.9 29 7.9S31.9 9.2 31.9 10.8 30.6 13.7 29 13.7 26.1 12.4 26.1 10.8ZM24.9 6.9C24.9 5.3 26.2 4 27.8 4S30.7 5.3 30.7 6.9 29.4 9.8 27.8 9.8 24.9 8.5 24.9 6.9Z", "#f7a8c4", 0.0, 1.0),
                Layer("M28.6 8.2C28.6 6.87 29.67 5.8 31 5.8S33.4 6.87 33.4 8.2 32.33 10.6 31 10.6 28.6 9.53 28.6 8.2Z", "#f2c14e", 0.0, 1.0),
            ]
        }
    }

    /// Reads the absolute SVG commands that the drawings use: M L H V C S Q Z.
    static func path(_ d: String) -> Path {
        var out = Path()
        var last = CGPoint.zero
        var control: CGPoint?
        var command: Character = "M"
        var numbers: [CGFloat] = []

        func size(_ c: Character) -> Int {
            switch c {
            case "H", "V": return 1
            case "S", "Q": return 4
            case "C": return 6
            default: return 2
            }
        }
        func run() {
            guard numbers.count == size(command) else { return }
            let n = numbers
            numbers.removeAll(keepingCapacity: true)
            var next: CGPoint?
            switch command {
            case "M":
                last = CGPoint(x: n[0], y: n[1])
                out.move(to: last)
                // More pairs after a move are lines.
                command = "L"
            case "L":
                last = CGPoint(x: n[0], y: n[1])
                out.addLine(to: last)
            case "H":
                last.x = n[0]
                out.addLine(to: last)
            case "V":
                last.y = n[0]
                out.addLine(to: last)
            case "Q":
                last = CGPoint(x: n[2], y: n[3])
                out.addQuadCurve(to: last, control: CGPoint(x: n[0], y: n[1]))
            case "S":
                let first = control.map { CGPoint(x: 2 * last.x - $0.x, y: 2 * last.y - $0.y) } ?? last
                next = CGPoint(x: n[0], y: n[1])
                last = CGPoint(x: n[2], y: n[3])
                out.addCurve(to: last, control1: first, control2: next!)
            case "C":
                next = CGPoint(x: n[2], y: n[3])
                last = CGPoint(x: n[4], y: n[5])
                out.addCurve(to: last, control1: CGPoint(x: n[0], y: n[1]), control2: next!)
            default:
                break
            }
            control = next
        }

        var word = ""
        func finish() {
            guard !word.isEmpty else { return }
            if let v = Double(word) { numbers.append(CGFloat(v)) }
            word = ""
            run()
        }
        for c in d {
            if c.isLetter {
                finish()
                if c == "Z" {
                    out.closeSubpath()
                    control = nil
                } else {
                    command = c
                }
            } else if c == "-" || (c == "." && word.contains(".")) {
                finish()
                word = String(c)
            } else if c == " " || c == "," {
                finish()
            } else {
                word.append(c)
            }
        }
        finish()
        return out
    }
}

/// What the id of an agent decides: its shape and its own rhythm. Same dice as the web app.
struct FaceTraits: Equatable {
    let body: Int
    let gap: CGFloat
    let tall: CGFloat
    let mouth: Int
    let blink: Double
    let blinkLate: Double
    let look: Double
    let lookLate: Double
    let quirk: Int
    let tilt: Double
    let pace: Double
    let paceLate: Double

    init(id: String) {
        var n: UInt32 = 0x811c_9dc5
        for b in id.utf8 { n = (n ^ UInt32(b)) &* 0x0100_0193 }
        func dice(_ most: UInt32) -> UInt32 {
            n = n &* 1_664_525 &+ 1_013_904_223
            return (n >> 16) % most
        }
        _ = dice(9)
        body = Int(dice(UInt32(FaceArt.bodies.count)))
        gap = 5 + CGFloat(dice(3)) * 0.8
        tall = 2.6 + CGFloat(dice(3)) * 0.7
        mouth = Int(dice(4))
        let blinkMs = 7600 + dice(7300)
        blink = Double(blinkMs) / 1000
        blinkLate = Double(dice(blinkMs)) / 1000
        let lookMs = 13100 + dice(6700)
        look = Double(lookMs) / 1000
        lookLate = Double(dice(lookMs)) / 1000
        quirk = Int(dice(3))
        tilt = Double(dice(7)) - 3
        let paceMs = 17300 + dice(9100)
        pace = Double(paceMs) / 1000
        paceLate = Double(dice(paceMs)) / 1000
    }
}

/// How the face stands at one moment. Without a time it rests.
struct FacePose: Equatable {
    var left: CGFloat = 1
    var right: CGFloat = 1
    var look = CGPoint.zero
    var turn: Double = 0
    var lift: CGFloat = 0
    var wide: CGFloat = 1
    var high: CGFloat = 1
    var sway: Double = 0
    var glow: Double = 0.55

    init() {}

    init(_ traits: FaceTraits, at time: Double, busy: Bool) {
        func part(_ length: Double, _ late: Double) -> Double {
            let p = ((time + late) / length).truncatingRemainder(dividingBy: 1)
            return p < 0 ? p + 1 : p
        }
        func wave(_ length: Double) -> Double { sin((time + traits.paceLate) / length * 2 * .pi) }

        let b = part(traits.blink, traits.blinkLate)
        let shut = Self.dip(b, at: 0.99, half: 0.01)
        left = shut
        right = shut
        if traits.quirk == 0 { left = min(shut, Self.dip(b, at: 0.96, half: 0.01)); right = left }
        if traits.quirk == 1 { right = min(shut, Self.dip(b, at: 0.48, half: 0.02)) }

        if busy {
            // Reads line after line, and rocks along.
            look = CGPoint(x: 2.3 * wave(2.1), y: 0.5 + 0.6 * wave(1.05))
            turn = 2.5 * wave(1.6)
            lift = CGFloat(abs(wave(1.6))) * 1.4
            wide = 1 + CGFloat(wave(0.8)) * 0.02
            high = 1 - CGFloat(wave(0.8)) * 0.02
            sway = 3 * wave(0.8)
            glow = 0.75 + 0.2 * wave(1.6)
            return
        }
        let l = part(traits.look, traits.lookLate)
        look = Self.glance(l)
        let breath = CGFloat(wave(4.6)) * 0.012
        wide = 1 + breath
        high = 1 - breath
        glow = 0.55 + 0.12 * wave(4.6)
        // Now and then a little hop, tilt or stretch.
        let g = part(traits.pace, traits.paceLate)
        if g > 0.94 {
            let k = (g - 0.94) / 0.06
            let bump = sin(k * .pi)
            switch traits.quirk {
            case 0:
                lift = CGFloat(abs(sin(k * 2 * .pi))) * 3
            case 1:
                turn = 9 * bump
            default:
                high = 1 + CGFloat(bump) * 0.07
                wide = 1 - CGFloat(bump) * 0.04
            }
        }
    }

    private static func dip(_ p: Double, at middle: Double, half: Double) -> CGFloat {
        let far = abs(p - middle)
        return far >= half ? 1 : CGFloat(0.08 + 0.92 * far / half)
    }

    private static func glance(_ p: Double) -> CGPoint {
        let stops: [(Double, Double, Double)] = [
            (0, 0, 0), (0.62, 0, 0), (0.65, 2.2, -0.7), (0.71, 2.2, -0.7),
            (0.74, -1.9, 0.5), (0.79, -1.9, 0.5), (0.82, 0, 0), (1, 0, 0),
        ]
        guard let i = stops.firstIndex(where: { $0.0 >= p }), i > 0 else { return .zero }
        let (a, b) = (stops[i - 1], stops[i])
        let k = (p - a.0) / (b.0 - a.0)
        let e = k * k * (3 - 2 * k)
        return CGPoint(x: a.1 + (b.1 - a.1) * e, y: a.2 + (b.2 - a.2) * e)
    }
}

private struct MovingFacesKey: EnvironmentKey {
    static let defaultValue = true
}

extension EnvironmentValues {
    /// The owner's own choice under Preferences.
    var movingFaces: Bool {
        get { self[MovingFacesKey.self] }
        set { self[MovingFacesKey.self] = newValue }
    }
}

struct AgentFaceView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.movingFaces) private var movingFaces

    let agent: Agent
    var size: CGFloat = 38
    var busy: Bool = false
    /// Old messages keep still, so that a long chat stays light.
    var still: Bool = false

    private var moves: Bool { movingFaces && !reduceMotion && !still }

    var body: some View {
        let traits = FaceTraits(id: agent.id)
        let hex = agent.color.isEmpty ? TalthoPalette.defaultAgentHex(for: agent.id) : agent.color
        let color = TalthoPalette.fromHex(hex)
        TimelineView(.animation(minimumInterval: busy ? 1.0 / 30 : 1.0 / 20, paused: !moves)) { line in
            let pose = moves
                ? FacePose(traits, at: line.date.timeIntervalSinceReferenceDate, busy: busy)
                : FacePose()
            // The canvas is larger than the face, for a hat and the glow.
            Canvas { context, canvas in
                draw(&context, canvas, traits, pose, color)
            }
            .frame(width: size * 1.7, height: size * 1.7)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }

    private func draw(_ context: inout GraphicsContext, _ canvas: CGSize, _ traits: FaceTraits, _ pose: FacePose, _ color: Color) {
        let unit = size / 40
        context.translateBy(x: (canvas.width - size) / 2, y: (canvas.height - size) / 2)
        context.scaleBy(x: unit, y: unit)
        let worn = agent.accessory
        if worn.isHat {
            context.translateBy(x: 2, y: 3.8)
            context.scaleBy(x: 0.9, y: 0.9)
        }
        // It stands on the ground: turn and stretch from its feet.
        context.translateBy(x: 20, y: 37 - pose.lift)
        context.rotate(by: .degrees(pose.turn))
        context.scaleBy(x: pose.wide, y: pose.high)
        context.translateBy(x: -20, y: -37)

        let shape = FaceArt.bodies[traits.body]
        if agent.glow {
            context.drawLayer { light in
                light.addFilter(.blur(radius: 4.5 * unit))
                light.opacity = pose.glow
                light.translateBy(x: 20, y: 20)
                light.scaleBy(x: 1.16, y: 1.16)
                light.translateBy(x: -20, y: -20)
                light.fill(shape, with: .color(color))
            }
        }
        context.fill(shape, with: .color(color))

        var look = context
        look.translateBy(x: 20 + pose.look.x, y: 20 + pose.look.y)
        look.rotate(by: .degrees(traits.tilt))
        look.translateBy(x: -20, y: -20)
        eye(look, x: 20 - traits.gap, tall: traits.tall * pose.left)
        eye(look, x: 20 + traits.gap, tall: traits.tall * pose.right)
        if traits.mouth == 3 {
            look.fill(FaceArt.mouths[3], with: .color(FaceArt.ink))
        } else {
            look.stroke(FaceArt.mouths[traits.mouth], with: .color(FaceArt.ink), style: StrokeStyle(lineWidth: 1.7, lineCap: .round))
        }

        var extra = worn.isOnEyes ? look : context
        if !worn.isOnEyes {
            extra.translateBy(x: 20, y: 12)
            extra.rotate(by: .degrees(pose.sway))
            extra.translateBy(x: -20, y: -12)
        }
        for layer in FaceArt.drawings[worn] ?? [] {
            var piece = extra
            piece.opacity = layer.seen
            if layer.line == 0 {
                piece.fill(layer.path, with: .color(layer.color))
            } else {
                piece.stroke(layer.path, with: .color(layer.color), style: StrokeStyle(lineWidth: layer.line, lineCap: .round, lineJoin: .round))
            }
        }
    }

    private func eye(_ context: GraphicsContext, x: CGFloat, tall: CGFloat) {
        context.fill(Path(ellipseIn: CGRect(x: x - 2.3, y: 18.5 - tall, width: 4.6, height: tall * 2)), with: .color(FaceArt.ink))
        guard tall > 1.6 else { return }
        context.fill(Path(ellipseIn: CGRect(x: x + 0.05, y: 18.8 - tall / 1.4, width: 1.4, height: 1.4)), with: .color(.white.opacity(0.85)))
    }
}
