import Foundation

public enum GeminiModelPolicy {
    /// The website's list, in the order the models are tried. Each has its own free quota.
    public static let allowedModels: [String] = [
        "gemini-3.6-flash",
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite"
    ]

    /// 3.8 Flash does not accept MINIMAL.
    public static func thinkingLevel(for model: String) -> String {
        model == "gemini-3.8-flash" ? "LOW" : "MINIMAL"
    }

    public static func isEligible(id: String, methods: [String]) -> Bool {
        let value = normalize(id)
        return methods.contains("generateContent") && allowedModels.contains(value)
    }

    public static func sort(_ models: [String]) -> [String] {
        let available = Set(models.map(normalize))
        return allowedModels.filter { available.contains($0) }
    }

    public static func normalize(_ id: String) -> String {
        id.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "^models/", with: "", options: .regularExpression)
            .lowercased()
    }
}

public enum GeminiAccessIssue: String {
    case invalidKey = "invalid-key"
    case restricted
    case denied

    private static let invalidKeyReasons: Set<String> = ["API_KEY_INVALID", "API_KEY_EXPIRED", "API_KEY_NOT_FOUND"]
    private static let restrictedProjectReasons: Set<String> = [
        "API_KEY_SERVICE_BLOCKED", "API_KEY_HTTP_REFERRER_BLOCKED", "API_KEY_IP_ADDRESS_BLOCKED",
        "API_KEY_ANDROID_APP_BLOCKED", "API_KEY_IOS_APP_BLOCKED", "API_KEY_UNRESTRICTED",
        "SERVICE_DISABLED", "CONSUMER_INVALID", "BILLING_DISABLED", "FREE_TIER_VERIFICATION_REQUIRED"
    ]
    public static let deniedGuidance = "Google denied generation access. Check the key’s API restrictions and the same project’s verification and billing status in Google AI Studio."
    public static let connectionRequired = "Connect Gemini in Settings and verify that at least one model can generate."

    public static func classify(status: Int, reasons: [String], message: String) -> Self? {
        let invalidKeyMessage = #"\b(?:api key not valid|invalid api key|api key (?:has expired|was reported as leaked|has been revoked))\b"#
        if status == 401 || reasons.contains(where: invalidKeyReasons.contains) ||
            ([400, 403].contains(status) && message.range(of: invalidKeyMessage, options: [.regularExpression, .caseInsensitive]) != nil) { return .invalidKey }
        if reasons.contains(where: restrictedProjectReasons.contains) { return .restricted }
        return status == 403 ? .denied : nil
    }

    public var connectionStatus: String {
        self == .invalidKey ? "invalid" : "access-denied"
    }

    public var message: String {
        switch self {
        case .invalidKey: "Google rejected this Gemini API key. Check that the key is active in Google AI Studio."
        case .restricted: "Google blocked Gemini API access for this key or project. Check the key’s Generative Language API restrictions and the project’s verification and billing status in Google AI Studio."
        case .denied: "Google denied access to this model."
        }
    }
}

public enum GeminiQuota {
    /// A quota ID can contain both PerProject and PerModel. Only switch models
    /// when every reported violation is about one model.
    public static func scope(status: Int, payload: String) -> String? {
        guard status == 429 else { return nil }
        let ids = payload.matches(of: #/"quotaId"\s*:\s*"([^"]+)"/#).map { String($0.output.1) }
        if !ids.isEmpty { return ids.allSatisfy { matches("per[_ -]?model", $0) } ? "model" : "project" }
        if matches("per[_ -]?model", payload), !matches("project.wide|across all models", payload) { return "model" }
        if matches("per.?day|daily quota|(?:requests?|tokens?) per day|project.{0,40}quota|quota.{0,40}project", payload) { return "project" }
        return matches("model[_ -]specific|model quota", payload) ? "model" : "unknown"
    }

    private static func matches(_ pattern: String, _ text: String) -> Bool {
        text.range(of: pattern, options: [.caseInsensitive, .regularExpression]) != nil
    }
}

public enum GeminiRetryTiming {
    public static func transientDelay(failureCount: Int, retryAfter: TimeInterval = 0) -> TimeInterval {
        let steps: [TimeInterval] = [2, 4, 8]
        let index = min(max(0, failureCount - 1), steps.count - 1)
        return max(steps[index], retryAfter)
    }
}

public final class JSONArrayItemStreamParser {
    private enum Container { case object, array }
    private let property: String
    private var buffer: [Character] = []
    private var cursor = 0
    private var stack: [Container] = []
    private var inString = false
    private var escaped = false
    private var stringStart: Int?
    private var rootKey: String?
    private var pendingRootKey: String?
    private var arrayDepth = 0
    private var itemStart: Int?

    public init(property: String) { self.property = property }

    public func reset() {
        buffer.removeAll(keepingCapacity: true)
        cursor = 0
        stack.removeAll(keepingCapacity: true)
        inString = false
        escaped = false
        stringStart = nil
        rootKey = nil
        pendingRootKey = nil
        arrayDepth = 0
        itemStart = nil
    }

    private func compactBuffer() {
        // Keep only text needed by a live string or target-array item;
        // stack, keys and depth do not reference the consumed prefix.
        let retainFrom = min(cursor, itemStart ?? cursor, inString ? (stringStart ?? cursor) : cursor)
        guard retainFrom >= 4096 else { return }
        buffer = Array(buffer.dropFirst(retainFrom))
        cursor -= retainFrom
        stringStart = inString ? stringStart.map { $0 - retainFrom } : nil
        itemStart = itemStart.map { $0 - retainFrom }
    }

    public func append(_ fragment: String) -> [[String: Any]] {
        buffer.append(contentsOf: fragment)
        var items: [[String: Any]] = []
        while cursor < buffer.count {
            let index = cursor
            cursor += 1
            let character = buffer[index]
            if inString {
                if escaped { escaped = false }
                else if character == "\\" { escaped = true }
                else if character == "\"" {
                    inString = false
                    if stack.count == 1, case .object = stack[0], arrayDepth == 0, let start = stringStart {
                        let raw = String(buffer[start...index])
                        rootKey = try? JSONDecoder().decode(String.self, from: Data(raw.utf8))
                    }
                }
                continue
            }
            if character == "\"" {
                inString = true
                stringStart = index
                continue
            }
            if character.isWhitespace { continue }
            if character == ":", stack.count == 1, case .object = stack[0], arrayDepth == 0 {
                pendingRootKey = rootKey
                rootKey = nil
                continue
            }
            if character == "{" || character == "[" {
                if character == "[", pendingRootKey == property, stack.count == 1, case .object = stack[0] {
                    arrayDepth = stack.count + 1
                    pendingRootKey = nil
                }
                if arrayDepth > 0, character == "{", stack.count == arrayDepth { itemStart = index }
                stack.append(character == "{" ? .object : .array)
                continue
            }
            if character == "}" || character == "]" {
                guard let last = stack.last,
                      (character == "}" && { if case .object = last { return true }; return false }()) ||
                      (character == "]" && { if case .array = last { return true }; return false }()) else { continue }
                stack.removeLast()
                if character == "}", arrayDepth > 0, stack.count == arrayDepth, let start = itemStart {
                    let raw = String(buffer[start...index])
                    if let value = (try? StructuredResponse.decodeJSON(StructuredResponse.rejectConflictingFields(raw))) as? [String: Any] { items.append(value) }
                    itemStart = nil
                }
                if character == "]", arrayDepth > 0, stack.count + 1 == arrayDepth { arrayDepth = 0 }
                continue
            }
            if character == ",", stack.count == 1, case .object = stack[0], arrayDepth == 0 {
                rootKey = nil
                pendingRootKey = nil
            }
        }
        compactBuffer()
        return items
    }
}
