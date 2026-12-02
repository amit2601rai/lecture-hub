import Foundation

/// Decides which subjects (if any) a video or playlist belongs to.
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

    /// Kept in sync with `KW` in site/core.js.
    static let keywords: [Subject: [String: Int]] = [
        .physics: [
            "physics": 3, "quantum": 3, "relativity": 3, "classical mechanics": 3,
            "quantum mechanics": 3, "general relativity": 3, "special relativity": 3,
            "electromagnetism": 3, "electrodynamics": 3, "thermodynamics": 3,
            "statistical mechanics": 3, "statistical physics": 3, "particle physics": 3,
            "nuclear physics": 3, "plasma physics": 3, "string theory": 3, "field theory": 3,
            "gauge theory": 3, "standard model": 3, "qft": 3, "condensed matter": 3,
            "schrödinger": 3, "schrodinger": 3, "kinematics": 3, "superconductivity": 3,
            "fluid dynamics": 2, "gravitation": 2, "magnetism": 2, "electricity": 2,
            "oscillations": 2, "optics": 2, "higgs": 2, "photon": 2, "lagrangian": 2,
            "hamiltonian": 2, "feynman": 2, "wave function": 2, "newtonian": 2, "mechanics": 2,
            "muon": 2, "neutrino": 2, "neutrinos": 2, "collider": 2, "electron": 1, "entropy": 1,
            "waves": 1, "accelerator": 1, "particle": 1,
        ],
        .maths: [
            "mathematics": 3, "maths": 3, "math": 3, "calculus": 3, "algebra": 3,
            "linear algebra": 3, "topology": 3, "number theory": 3, "real analysis": 3,
            "complex analysis": 3, "differential equations": 3, "combinatorics": 3,
            "group theory": 3, "category theory": 3, "geometry": 2, "probability": 2,
            "statistics": 2, "theorem": 2, "fourier": 2, "riemann": 2, "proof": 1, "matrix": 1,
            "integral": 1,
        ],
        .computerScience: [
            "computer science": 3, "algorithm": 3, "algorithms": 3, "data structures": 3,
            "programming": 3, "machine learning": 3, "deep learning": 3,
            "artificial intelligence": 3, "operating systems": 3, "compiler": 3, "compilers": 3,
            "distributed systems": 3, "cryptography": 3, "computer architecture": 3,
            "neural network": 3, "neural networks": 3, "theory of computation": 3,
            "computer vision": 3, "large language models": 3, "cs50": 3, "database": 2,
            "databases": 2, "python": 2, "java": 2, "software": 2, "networking": 2, "nlp": 2,
            "llm": 2, "cs": 2, "complexity": 1,
        ],
        .systems: [
            "distributed systems": 3, "distributed system": 3, "distributed computing": 3,
            "distributed database": 3, "distributed databases": 3, "database": 3, "databases": 3,
            "dbms": 3, "sql": 2, "nosql": 3, "postgres": 3, "postgresql": 3, "mysql": 3,
            "sqlite": 3, "innodb": 3, "rocksdb": 3, "myrocks": 3, "vitess": 3, "lsm tree": 3,
            "b tree": 2, "storage engine": 3, "query optimization": 3, "query optimizer": 3,
            "query execution": 3, "query planning": 3, "concurrency control": 3, "mvcc": 3,
            "two phase commit": 3, "two phase locking": 3, "transactions": 1, "acid": 1,
            "crash recovery": 3, "write ahead log": 3, "buffer pool": 3, "hash tables": 1,
            "join algorithms": 3, "raft": 2, "paxos": 3, "consensus": 1,
            "state machine replication": 3, "replication": 1, "quorum": 2, "quorums": 2,
            "linearizability": 3, "eventual consistency": 3, "consistency": 1, "cap theorem": 3,
            "crdt": 3, "crdts": 3, "vector clocks": 3, "logical clocks": 3, "byzantine": 2,
            "fault tolerance": 2, "sharding": 3, "partitioning": 1, "spanner": 2, "bigtable": 3,
            "dynamodb": 3, "apache cassandra": 3, "cassandra": 1, "zookeeper": 3, "etcd": 3,
            "foundationdb": 3, "cockroachdb": 3, "tidb": 3, "mongodb": 2, "redis": 2,
            "apache kafka": 3, "kafka streams": 3, "kafka connect": 3, "kafka": 1, "flink": 3,
            "apache flink": 3, "apache spark": 3, "pyspark": 3, "spark": 1, "hadoop": 3,
            "mapreduce": 3, "map reduce": 3, "hdfs": 3, "apache beam": 3, "apache pinot": 3,
            "pinot": 1, "druid": 1, "clickhouse": 3, "duckdb": 3, "snowflake": 1, "bigquery": 3,
            "redshift": 2, "stream processing": 3, "streaming systems": 3, "event streaming": 3,
            "batch processing": 3, "data processing": 2, "data pipeline": 2, "data pipelines": 2,
            "data engineering": 3, "data warehouse": 3, "data warehouses": 3, "data lake": 3,
            "lakehouse": 3, "iceberg": 1, "parquet": 3, "olap": 3, "oltp": 3, "columnar": 2,
            "column store": 3, "big data": 2, "event sourcing": 3, "message queue": 3,
            "message queues": 3, "change data capture": 3, "cdc": 1, "data intensive": 3,
            "data systems": 3, "cloud computing": 2, "key value": 2, "storage systems": 3,
            "file system": 2, "file systems": 2, "gfs": 2, "osdi": 3, "nsdi": 3, "sosp": 3,
            "vldb": 3, "sigmod": 3, "streaming": 1,
        ],
        .space: [
            "astronomy": 3, "astrophysics": 3, "cosmology": 3, "galaxy": 3, "galaxies": 3,
            "black hole": 3, "black holes": 3, "telescope": 3, "jwst": 3, "spacecraft": 3,
            "astronaut": 3, "solar system": 3, "exoplanet": 3, "exoplanets": 3, "supernova": 3,
            "dark matter": 3, "dark energy": 3, "big bang": 3, "space": 2, "nasa": 2, "planet": 2,
            "planets": 2, "mars": 2, "orbit": 2, "rocket": 2, "artemis": 2, "webb": 2, "moon": 1,
            "stars": 1, "launch": 1,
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
