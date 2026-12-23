// Temporary: uses the built app through macOS accessibility, as a person without a key would.
import AppKit
let pid = pid_t(CommandLine.arguments[1])!, app = AXUIElementCreateApplication(pid)
print("accessibility trusted:", AXIsProcessTrusted())
func attr(_ e: AXUIElement, _ n: String) -> AnyObject? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, n as CFString, &v) == .success ? v : nil }
func text(_ e: AXUIElement) -> String { ["AXTitle", "AXDescription", "AXValue", "AXPlaceholderValue"].compactMap { attr(e, $0) as? String }.filter { !$0.isEmpty }.joined(separator: " / ") }
func walk(_ e: AXUIElement, _ depth: Int = 0, _ visit: (AXUIElement, String, String) -> Bool) -> Bool {
    if visit(e, attr(e, "AXRole") as? String ?? "", text(e)) { return true }
    guard depth < 60, let kids = attr(e, "AXChildren") as? [AXUIElement] else { return false }
    for kid in kids where walk(kid, depth + 1, visit) { return true }
    return false
}
func find(_ role: String, _ words: String, wait: Double = 15) -> AXUIElement? {
    let end = Date().addingTimeInterval(wait)
    repeat { var hit: AXUIElement?; _ = walk(app) { e, r, t in if r == role && t.localizedCaseInsensitiveContains(words) { hit = e; return true }; return false }; if let hit { return hit }; Thread.sleep(forTimeInterval: 0.5) } while Date() < end
    return nil
}
func key(_ code: CGKeyCode, _ string: String? = nil) { for down in [true, false] { let ev = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down)!; if let string { let u = Array(string.utf16); ev.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u) }; ev.postToPid(pid); Thread.sleep(forTimeInterval: 0.02) } }
func shoot(_ name: String) { let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture"); p.arguments = ["-x", name]; try? p.run(); p.waitUntilExit() }
guard let field = find("AXTextField", "custom topic", wait: 25) else { print("FAIL no custom topic field"); shoot("out/fail.png"); exit(1) }
shoot("out/1-start.png")
AXUIElementSetAttributeValue(field, "AXFocused" as CFString, kCFBooleanTrue); Thread.sleep(forTimeInterval: 0.5)
for c in "Volcano" { key(0, String(c)) }; key(36, "\r"); Thread.sleep(forTimeInterval: 1.5); shoot("out/2-topic.png")
guard let start = find("AXButton", "start", wait: 5) else { print("FAIL no start button"); exit(1) }
print("pressed:", text(start), AXUIElementPerformAction(start, "AXPress" as CFString).rawValue)
let began = Date(); var last = -1, cards = 0
while Date().timeIntervalSince(began) < 60 {
    cards = 0; _ = walk(app) { _, r, t in if r == "AXStaticText" && t.contains("Adapted from Wikipedia") { cards += 1 }; return false }
    if cards != last { print(String(format: "%.1fs", Date().timeIntervalSince(began)), "cards with a Wikipedia credit on screen:", cards); last = cards; if cards == 1 { shoot("out/3-first-card.png") } }
    if find("AXButton", "Generate 7 more", wait: 0) != nil { break }
    Thread.sleep(forTimeInterval: 0.2)
}
Thread.sleep(forTimeInterval: 1.5); shoot("out/4-feed.png")
var lines: [String] = []
cards = 0; _ = walk(app) { _, r, t in if r == "AXStaticText" { if t.contains("Adapted from Wikipedia") { cards += 1 }; if t.count > 40 { lines.append(t) } }; return false }
print("cards with a Wikipedia credit:", cards); print(lines.prefix(30).joined(separator: "\n"))
let body = lines.filter { $0.hasSuffix(".") }; print("repeated sentences:", body.count - Set(body).count)
var more = false
if let button = find("AXButton", "Learn more", wait: 5) { print("pressed: Learn more", AXUIElementPerformAction(button, "AXPress" as CFString).rawValue); more = find("AXStaticText", "More from Wikipedia", wait: 15) != nil; shoot("out/5-learn-more.png") }
print("Learn more worked:", more); print(cards > 0 && more ? "PASS" : "FAIL"); exit(cards > 0 && more ? 0 : 1)
