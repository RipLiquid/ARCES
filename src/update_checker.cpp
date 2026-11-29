#include "update_checker.hpp"
#include <nlohmann/json.hpp>
#include <algorithm>
#include <array>
#include <cctype>
#include <stdexcept>
#include <string_view>
#include <vector>

namespace arces {
namespace {
struct Version {
    std::array<std::string,3> core;
    std::vector<std::string> prerelease;
};
bool digit(char c) { return c >= '0' && c <= '9'; }
bool alpha(char c) { return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'); }
bool numeric(const std::string& value) {
    return !value.empty() && std::all_of(value.begin(), value.end(), digit);
}
std::vector<std::string> identifiers(std::string_view text, bool prerelease) {
    std::vector<std::string> result;
    while (true) {
        const auto dot = text.find('.');
        const std::string item(text.substr(0,dot));
        if (item.empty() || !std::all_of(item.begin(),item.end(),[](char c) { return digit(c) || alpha(c) || c == '-'; }) ||
            (prerelease && numeric(item) && item.size() > 1 && item.front() == '0'))
            throw std::invalid_argument("Invalid semantic version identifier.");
        result.push_back(item);
        if (dot == std::string_view::npos) break;
        text.remove_prefix(dot + 1);
    }
    return result;
}
Version parseVersion(std::string text) {
    if (text.empty() || text.size() > 256) throw std::invalid_argument("Expected a semantic version such as 0.5.0.");
    if (text.front() == 'v') text.erase(0,1);
    const auto plus = text.find('+');
    if (plus != std::string::npos) {
        identifiers(std::string_view(text).substr(plus+1),false);
        text.resize(plus);
    }
    Version result;
    const auto dash = text.find('-');
    if (dash != std::string::npos) {
        result.prerelease = identifiers(std::string_view(text).substr(dash+1),true);
        text.resize(dash);
    }
    const auto core = identifiers(text,false);
    if (core.size() != 3) throw std::invalid_argument("Expected a three-part semantic version.");
    for (std::size_t i=0;i<3;++i) {
        if (!numeric(core[i]) || (core[i].size()>1 && core[i][0]=='0'))
            throw std::invalid_argument("Invalid semantic version number.");
        result.core[i]=core[i];
    }
    return result;
}
int numericCompare(const std::string& a,const std::string& b) {
    if (a.size()!=b.size()) return a.size()<b.size() ? -1 : 1;
    return a==b ? 0 : a<b ? -1 : 1;
}
std::string header(const ReleaseResponse& response,const std::string& name) {
    const auto found=response.headers.find(name);
    return found==response.headers.end() ? "" : found->second;
}
std::string lower(std::string value) {
    for (auto& c:value) c=static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return value;
}
std::string consoleText(const std::string& text,std::size_t maximum) {
    std::string result;
    for (unsigned char c:text) {
        if (result.size()>=maximum) break;
        if (c=='\r') continue;
        if (c=='\n' || c=='\t' || (c>=32 && c!=127)) result+=static_cast<char>(c);
        else result+='?';
    }
    // Never end in a partial UTF-8 sequence when truncating a note.
    if (result.size()>=maximum) {
        auto i=result.size();
        while (i>0 && (static_cast<unsigned char>(result[i-1])&0xc0)==0x80) --i;
        if (i>0 && (static_cast<unsigned char>(result[i-1])&0x80)!=0) result.resize(i-1);
        result+="\n[Release notes truncated; open the release page for the full text.]";
    }
    return result;
}
std::string tagUrl(const std::string& tag) {
    std::string encoded;
    const char* hex="0123456789ABCDEF";
    for (unsigned char c:tag) {
        if (alpha(static_cast<char>(c)) || digit(static_cast<char>(c)) || c=='-' || c=='.') encoded+=static_cast<char>(c);
        else { encoded+='%';encoded+=hex[c>>4];encoded+=hex[c&15]; }
    }
    return std::string(githubReleasesPage)+"/tag/"+encoded;
}
}

int compareVersions(const std::string& left,const std::string& right) {
    const auto a=parseVersion(left),b=parseVersion(right);
    for (std::size_t i=0;i<3;++i) {
        const int compared=numericCompare(a.core[i],b.core[i]);
        if (compared) return compared;
    }
    if (a.prerelease.empty() || b.prerelease.empty())
        return a.prerelease.empty()==b.prerelease.empty() ? 0 : a.prerelease.empty() ? 1 : -1;
    for (std::size_t i=0;i<std::min(a.prerelease.size(),b.prerelease.size());++i) {
        const auto& x=a.prerelease[i]; const auto& y=b.prerelease[i];
        if (x==y) continue;
        if (numeric(x) && numeric(y)) return numericCompare(x,y);
        if (numeric(x)!=numeric(y)) return numeric(x) ? -1 : 1;
        return x<y ? -1 : 1;
    }
    return a.prerelease.size()==b.prerelease.size() ? 0 : a.prerelease.size()<b.prerelease.size() ? -1 : 1;
}

UpdateResult checkForUpdates(const std::string& installed,const ReleaseFetcher& fetch) {
    parseVersion(installed); // Reject bad local versions before making any request.
    const auto response=fetch();
    if (response.body.size()>maximumReleaseResponse) throw std::runtime_error("GitHub release response exceeded 1 MiB.");
    UpdateResult result;
    result.installedVersion=installed;
    result.releaseUrl=githubReleasesPage;
    if (response.status==404) return result;
    if (response.status==429 || (response.status==403 &&
        (header(response,"x-ratelimit-remaining")=="0" || !header(response,"retry-after").empty() ||
         lower(response.body).find("rate limit")!=std::string::npos))) {
        std::string message="GitHub API rate limit reached. Try again later.";
        const auto retry=header(response,"retry-after");
        if (numeric(retry) && retry.size()<=10) message+=" Wait at least "+retry+" seconds before retrying.";
        throw std::runtime_error(message);
    }
    if (response.status!=200)
        throw std::runtime_error("Could not check GitHub releases (HTTP "+std::to_string(response.status)+"). Try again later.");
    const auto release=nlohmann::json::parse(response.body,nullptr,false);
    if (!release.is_object() || !release.contains("tag_name") || !release["tag_name"].is_string() ||
        !release.contains("draft") || !release["draft"].is_boolean() ||
        !release.contains("prerelease") || !release["prerelease"].is_boolean() ||
        (release.contains("body") && !release["body"].is_null() && !release["body"].is_string()))
        throw std::runtime_error("GitHub returned an invalid release response; no update recommendation was made.");
    const auto tag=release["tag_name"].get<std::string>();
    Version latest;
    try { latest=parseVersion(tag); }
    catch (const std::exception&) { throw std::runtime_error("GitHub release tag is not a supported semantic version; check the releases page manually."); }
    if (release["draft"].get<bool>() || release["prerelease"].get<bool>() || !latest.prerelease.empty())
        throw std::runtime_error("GitHub did not return a stable published release; no update recommendation was made.");
    result.latestVersion=tag;
    result.releaseUrl=tagUrl(tag);
    if (release.contains("body") && release["body"].is_string()) result.notes=consoleText(release["body"].get<std::string>(),2000);
    const int compared=compareVersions(installed,tag);
    result.status=compared<0 ? UpdateStatus::updateAvailable : compared==0 ? UpdateStatus::upToDate : UpdateStatus::newerLocal;
    return result;
}

void printUpdateResult(const UpdateResult& result,std::ostream& output) {
    output << "Installed ARCES: " << result.installedVersion << '\n';
    if (result.status==UpdateStatus::noRelease) {
        output << "GitHub did not return a published stable release (HTTP 404).\nReleases: " << result.releaseUrl << '\n';
        return;
    }
    output << "Latest stable release: " << result.latestVersion << '\n';
    if (result.status==UpdateStatus::updateAvailable) output << "An update is available.\n";
    else if (result.status==UpdateStatus::upToDate) output << "You are up to date.\n";
    else output << "Your installed version is newer than the latest stable release.\n";
    output << "Release notes and downloads: " << result.releaseUrl << '\n';
    if (!result.notes.empty()) output << "\nRelease notes:\n" << result.notes << '\n';
    output << "No files were downloaded or installed.\n";
}
}
