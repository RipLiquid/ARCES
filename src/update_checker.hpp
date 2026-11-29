#pragma once
#include <cstddef>
#include <functional>
#include <map>
#include <ostream>
#include <string>

namespace arces {
inline constexpr const char* githubReleasesApi = "https://api.github.com/repos/RipLiquid/ARCES/releases/latest";
inline constexpr const char* githubReleasesPage = "https://github.com/RipLiquid/ARCES/releases";
inline constexpr std::size_t maximumReleaseResponse = 1024 * 1024;
struct ReleaseResponse {
    int status = 0;
    std::string body;
    // HTTP transport stores these header names in lowercase.
    std::map<std::string, std::string> headers;
};
enum class UpdateStatus { noRelease, upToDate, updateAvailable, newerLocal };
struct UpdateResult {
    UpdateStatus status = UpdateStatus::noRelease;
    std::string installedVersion, latestVersion, releaseUrl, notes;
};
// SemVer precedence, ignoring build metadata; release tags may start with 'v'.
int compareVersions(const std::string& left, const std::string& right);
using ReleaseFetcher = std::function<ReleaseResponse()>;
UpdateResult checkForUpdates(const std::string& installed, const ReleaseFetcher& fetch);
void printUpdateResult(const UpdateResult& result, std::ostream& output);
ReleaseResponse fetchLatestRelease();
}
