import Foundation

/// Decides which of the four subjects (if any) a video or playlist belongs to.
///
/// How it works:
///  1. Normalise text: lowercase, turn every non-letter/digit into a space, pad with spaces.
///     "Lec 3: Quantum-Mechanics!" -> " lec 3 quantum mechanics "
///  2. Look for whole-word phrases (" quantum mechanics "), so "ai" never matches "said".
///  3. Score = keyword weight x2 if found in the title, x1 if only in the description,
///     +2 if the channel's hint is this subject.
///  4. Keep every subject whose score >= threshold. Empty set = hide the item.
enum TopicClassifier {
    static let threshold = 4

    static let keywords: [Subject: [String: Int]] = [
        .physics: [
            "physics": 3, "quantum": 3, "relativity": 3, "classical mechanics": 3,
            "electromagnetism": 3, "thermodynamics": 3, "statistical mechanics": 3,
            "particle physics": 3, "string theory": 3, "field theory": 3, "qft": 3,
            "condensed matter": 3, "optics": 2, "higgs": 2, "photon": 2, "lagrangian": 2,
            "hamiltonian": 2, "feynman": 2, "wave function": 2, "electron": 1, "entropy": 1,
        ],
        .maths: [
            "mathematics": 3, "maths": 3, "math": 3, "calculus": 3, "algebra": 3,
            "linear algebra": 3, "topology": 3, "number theory": 3, "real analysis": 3,
            "complex analysis": 3, "differential equations": 3, "combinatorics": 3,
            "group theory": 3, "category theory": 3, "geometry": 2, "probability": 2,
            "statistics": 2, "theorem": 2, "fourier": 2, "riemann": 2, "proof": 1,
            "matrix": 1, "integral": 1,
        ],
        .computerScience: [
            "computer science": 3, "algorithm": 3, "algorithms": 3, "data structures": 3,
            "programming": 3, "machine learning": 3, "deep learning": 3,
            "artificial intelligence": 3, "operating systems": 3, "compiler": 3,
            "compilers": 3, "distributed systems": 3, "cryptography": 3,
            "computer architecture": 3, "neural network": 3, "neural networks": 3,
            "theory of computation": 3, "computer vision": 3, "large language models": 3,
            "cs50": 3, "database": 2, "databases": 2, "python": 2, "java": 2,
            "software": 2, "networking": 2, "nlp": 2, "llm": 2, "cs": 2, "complexity": 1,
        ],
        .space: [
            "astronomy": 3, "astrophysics": 3, "cosmology": 3, "galaxy": 3, "galaxies": 3,
            "black hole": 3, "black holes": 3, "telescope": 3, "jwst": 3, "spacecraft": 3,
            "astronaut": 3, "solar system": 3, "exoplanet": 3, "exoplanets": 3,
            "supernova": 3, "dark matter": 3, "dark energy": 3, "big bang": 3,
            "space": 2, "nasa": 2, "planet": 2, "planets": 2, "mars": 2, "orbit": 2,
            "rocket": 2, "artemis": 2, "webb": 2, "moon": 1, "stars": 1, "launch": 1,
        ],
    ]

    /// Anything with these in the title is never shown (campus news, sports, shorts...).
    static let excluded: [String] = [
        "commencement", "graduation", "admissions", "campus tour", "alumni",
        "football", "basketball", "athletics", "trailer", "shorts", "private video", "deleted video",
    ]

    static let lectureSignals: [String] = [
        "lecture", "lec", "course", "class", "seminar", "colloquium", "tutorial",
        "part", "episode", "module", "week", "chapter", "problem set", "recitation",
    ]

    static func normalize(_ s: String) -> String {
        let chars = s.lowercased().unicodeScalars.map {
            CharacterSet.alphanumerics.contains($0) ? Character($0) : " "
        }
        return " " + String(chars).split(separator: " ").joined(separator: " ") + " "
    }

    private static func has(_ normalized: String, _ phrase: String) -> Bool {
        normalized.contains(" \(phrase) ")
    }

    static func classify(title: String, description: String, hint: Subject?) -> Set<Subject> {
        let t = normalize(title)
        if excluded.contains(where: { has(t, $0) }) { return [] }
        let d = normalize(String(description.prefix(600)))

        var result: Set<Subject> = []
        for (subject, words) in keywords {
            var score = (subject == hint) ? 2 : 0
            for (word, weight) in words {
                if has(t, word) { score += weight * 2 }
                else if has(d, word) { score += weight }
            }
            if score >= threshold { result.insert(subject) }
        }
        return result
    }

    static func looksLikeLecture(_ title: String) -> Bool {
        let t = normalize(title)
        return lectureSignals.contains(where: { has(t, $0) })
    }
}
