import Foundation

/// Seed list of university / research channels. Resolved to channel IDs once via
/// `channels.list?forHandle=` (1 quota unit each) and then cached.
///
/// Verify each handle on youtube.com before shipping; any handle that fails to
/// resolve is simply skipped. Add/remove freely.
struct CuratedChannel {
    let handle: String
    let hint: Subject?   // set only for channels that are (almost) entirely one subject
}

enum CuratedChannels {
    static let all: [CuratedChannel] = [
        .init(handle: "@mitocw", hint: nil),                // MIT OpenCourseWare
        .init(handle: "@stanford", hint: nil),              // Stanford
        .init(handle: "@YaleCourses", hint: nil),           // Open Yale Courses
        .init(handle: "@caltech", hint: nil),               // Caltech
        .init(handle: "@nptelhrd", hint: nil),              // NPTEL (IITs / IISc)
        .init(handle: "@cs50", hint: .computerScience),     // Harvard CS50
        .init(handle: "@OxfordMathematics", hint: .maths),  // Oxford Mathematical Institute
        .init(handle: "@PerimeterInstitute", hint: .physics),
        .init(handle: "@NASA", hint: .space),
        .init(handle: "@NASAJPL", hint: .space),
        .init(handle: "@fermilab", hint: .physics),
    ]
}
