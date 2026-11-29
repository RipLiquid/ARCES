#include "update_checker.hpp"
#include <nlohmann/json.hpp>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <vector>

using namespace arces;
void require(bool value,const std::string& message) { if (!value) throw std::runtime_error(message); }
void rejected(const std::function<void()>& action,const std::string& expected) {
    try { action(); }
    catch (const std::exception& e) {
        require(std::string(e.what()).find(expected)!=std::string::npos,std::string("Unexpected failure: ")+e.what());
        return;
    }
    throw std::runtime_error("Expected rejection: "+expected);
}
ReleaseResponse payload(const std::string& tag="v1.2.3",const std::string& notes="Changes and improvements.") {
    return {200,nlohmann::json{{"tag_name",tag},{"draft",false},{"prerelease",false},{"body",notes}}.dump(),{}};
}
UpdateResult check(const ReleaseResponse& response,const std::string& installed="1.2.3") {
    int calls=0;
    auto result=checkForUpdates(installed,[&] { ++calls; return response; });
    require(calls==1,"Update check must call the API exactly once.");
    return result;
}
int main() {
    try {
        const std::vector<std::string> precedence={"1.0.0-alpha","1.0.0-alpha.1","1.0.0-alpha.beta","1.0.0-beta",
            "1.0.0-beta.2","1.0.0-beta.11","1.0.0-rc.1","1.0.0","1.0.1","1.2.0","1.10.0","2.0.0"};
        for (std::size_t i=1;i<precedence.size();++i) {
            require(compareVersions(precedence[i-1],precedence[i])<0,"SemVer precedence failed.");
            require(compareVersions(precedence[i],precedence[i-1])>0,"SemVer reverse precedence failed.");
        }
        require(compareVersions("v1.2.3+build.9","1.2.3+other")==0,"Build metadata must not affect precedence.");
        require(compareVersions("999999999999999999999.0.0","1000000000000000000000.0.0")<0,"Version numeric comparison overflowed.");
        for (const auto* invalid:{"","1","1.2","1.2.3.4","01.2.3","1.02.3","1.2.03","1.2.3-01","1.2.3-","1.2.3+",
                "1.2.3+build..x","1.2.3-alpha..1","1.2.3+bad!","vv1.2.3"," 1.2.3","1.2.3\n"})
            rejected([&] { compareVersions(invalid,"1.2.3"); },"version");
        bool fetched=false;
        rejected([&] { checkForUpdates("invalid",[&] {fetched=true;return payload();}); },"version");
        require(!fetched,"Invalid local version must not make a request.");
        require(check(payload()).status==UpdateStatus::upToDate,"Equal release was not up to date.");
        require(check(payload("v1.10.0"),"1.9.0").status==UpdateStatus::updateAvailable,"New stable version was not offered.");
        require(check(payload("v1.2.3"),"1.2.3-rc.1").status==UpdateStatus::updateAvailable,"Stable must be newer than its prerelease.");
        require(check(payload("v0.4.0"),"0.5.0-dev").status==UpdateStatus::newerLocal,"Development build must not recommend a downgrade.");
        const auto noRelease=check({404,"Not Found",{}});
        require(noRelease.status==UpdateStatus::noRelease,"404 should report no stable release.");
        std::ostringstream noReleaseOutput;printUpdateResult(noRelease,noReleaseOutput);
        require(noReleaseOutput.str().find("up to date")==std::string::npos,"No release must not claim up to date.");
        for (int status:{400,401,403,500,503,302,304})
            rejected([&] { check({status,"{}",{}}); },"HTTP "+std::to_string(status));
        rejected([&] { check({429,"{}",{{"retry-after","60"}}}); },"Wait at least 60 seconds");
        rejected([&] { check({403,"{}",{{"x-ratelimit-remaining","0"}}}); },"rate limit reached");
        rejected([&] { check({403,"API rate limit exceeded",{}}); },"rate limit reached");
        rejected([&] { check({403,"{}",{{"retry-after","\x1b[31m"}}}); },"Try again later");
        for (const auto* body:{"not json","[]","null","{}",R"({"tag_name":23,"draft":false,"prerelease":false})",
             R"({"tag_name":"v1.2.3","draft":"false","prerelease":false})",
             R"({"tag_name":"v1.2.3","draft":false,"prerelease":false,"body":3})"})
            rejected([&] { check({200,body,{}}); },"invalid release response");
        for (const auto* key:{"draft","prerelease"}) {
            auto response=payload();auto json=nlohmann::json::parse(response.body);json[key]=true;response.body=json.dump();
            rejected([&] { check(response); },"stable published release");
        }
        rejected([&] { check(payload("v1.2.3-beta")); },"stable published release");
        rejected([&] { check(payload("latest")); },"not a supported semantic version");
        rejected([&] { check({200,std::string(maximumReleaseResponse+1,'x'),{}}); },"exceeded 1 MiB");
        rejected([&] { checkForUpdates("1.2.3",[]()->ReleaseResponse {throw std::runtime_error("network offline");}); },"network offline");
        auto response=payload("v1.2.3+build.01");
        auto json=nlohmann::json::parse(response.body);json["html_url"]="https://untrusted.example/download";response.body=json.dump();
        require(check(response).releaseUrl=="https://github.com/RipLiquid/ARCES/releases/tag/v1.2.3%2Bbuild.01","Release URL must stay on the project page.");
        auto nullNotes=payload();json=nlohmann::json::parse(nullNotes.body);json["body"]=nullptr;nullNotes.body=json.dump();
        require(check(nullNotes).notes.empty(),"Null release notes must be supported.");
        const auto sanitized=check(payload("v1.2.3","Notes\n\x1b[31mred\r\n"));
        require(sanitized.notes.find('\x1b')==std::string::npos && sanitized.notes.find('\r')==std::string::npos,"Terminal control bytes were not filtered.");
        require(check(payload("v1.2.3",std::string(3000,'x'))).notes.find("truncated")!=std::string::npos,"Long release notes need truncation.");
        const auto result=check(payload("v1.3.0"));
        std::ostringstream output;printUpdateResult(result,output);
        for (const auto* text:{"An update is available.","Release notes and downloads:","Changes and improvements.","No files were downloaded or installed."})
            require(output.str().find(text)!=std::string::npos,"Missing update-check output.");
        std::cout << "SemVer precedence, update decisions, API errors/rate limits, malformed responses, note sanitization and opt-in single-fetch behavior passed.\n";
        return 0;
    } catch (const std::exception& e) { std::cerr << e.what() << '\n';return 1; }
}
