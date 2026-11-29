#include "update_checker.hpp"
#include "version.hpp"
#include <stdexcept>

#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <winhttp.h>
#include <array>
#include <chrono>
#include <vector>

namespace arces {
namespace {
void failed(const std::string& action) {
    const auto code=GetLastError();
    if (code==ERROR_WINHTTP_TIMEOUT) throw std::runtime_error("GitHub update check timed out. Check your connection and try again.");
    if (code==ERROR_WINHTTP_SECURE_FAILURE) throw std::runtime_error("Could not verify the HTTPS connection to GitHub. Check your system clock, certificates, or proxy.");
    throw std::runtime_error("Could not contact GitHub ("+action+", Windows error "+std::to_string(code)+"). Check your internet connection or proxy and try again.");
}
class Handle {
public:
    HINTERNET value;
    explicit Handle(HINTERNET h):value(h) { if (!value) failed("open connection"); }
    Handle(const Handle&)=delete;
    Handle& operator=(const Handle&)=delete;
    ~Handle() { WinHttpCloseHandle(value); }
};
std::string responseHeader(HINTERNET request,const wchar_t* name) {
    DWORD bytes=0;
    if (!WinHttpQueryHeaders(request,WINHTTP_QUERY_CUSTOM,name,nullptr,&bytes,WINHTTP_NO_HEADER_INDEX)) {
        if (GetLastError()==ERROR_WINHTTP_HEADER_NOT_FOUND) return {};
        if (GetLastError()!=ERROR_INSUFFICIENT_BUFFER) failed("read response header");
    }
    if (bytes>8192) throw std::runtime_error("GitHub response header is too large.");
    std::vector<wchar_t> value(bytes/sizeof(wchar_t)+1);
    if (!WinHttpQueryHeaders(request,WINHTTP_QUERY_CUSTOM,name,value.data(),&bytes,WINHTTP_NO_HEADER_INDEX)) failed("read response header");
    std::string result;
    for (wchar_t c:value) { if (!c) break; if (c<32 || c>126) return {}; result+=static_cast<char>(c); }
    return result;
}
}

ReleaseResponse fetchLatestRelease() {
    const std::string agent="ARCES/" ARCES_VERSION " (+https://github.com/RipLiquid/ARCES)";
    const std::wstring userAgent(agent.begin(),agent.end());
    Handle session(WinHttpOpen(userAgent.c_str(),WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_NO_PROXY_NAME,WINHTTP_NO_PROXY_BYPASS,0));
    if (!WinHttpSetTimeouts(session.value,5000,5000,5000,5000)) failed("set connection timeouts");
    Handle connection(WinHttpConnect(session.value,L"api.github.com",INTERNET_DEFAULT_HTTPS_PORT,0));
    Handle request(WinHttpOpenRequest(connection.value,L"GET",L"/repos/RipLiquid/ARCES/releases/latest",nullptr,
        WINHTTP_NO_REFERER,WINHTTP_DEFAULT_ACCEPT_TYPES,WINHTTP_FLAG_SECURE));
    DWORD redirects=3;
    if (!WinHttpSetOption(request.value,WINHTTP_OPTION_MAX_HTTP_AUTOMATIC_REDIRECTS,&redirects,sizeof(redirects))) failed("limit redirects");
    DWORD policy=WINHTTP_OPTION_REDIRECT_POLICY_DISALLOW_HTTPS_TO_HTTP;
    if (!WinHttpSetOption(request.value,WINHTTP_OPTION_REDIRECT_POLICY,&policy,sizeof(policy))) failed("set HTTPS redirect policy");
    const auto began=std::chrono::steady_clock::now();
    const wchar_t* headers=L"Accept: application/vnd.github+json\r\nX-GitHub-Api-Version: 2026-03-10\r\n";
    if (!WinHttpSendRequest(request.value,headers,static_cast<DWORD>(-1L),WINHTTP_NO_REQUEST_DATA,0,0,0)) failed("send request");
    if (!WinHttpReceiveResponse(request.value,nullptr)) failed("receive response");
    DWORD status=0,bytes=sizeof(status);
    if (!WinHttpQueryHeaders(request.value,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_HEADER_NAME_BY_INDEX,&status,&bytes,WINHTTP_NO_HEADER_INDEX)) failed("read HTTP status");
    ReleaseResponse response;
    response.status=static_cast<int>(status);
    response.headers["retry-after"]=responseHeader(request.value,L"Retry-After");
    response.headers["x-ratelimit-remaining"]=responseHeader(request.value,L"X-RateLimit-Remaining");
    std::array<char,16384> buffer{};
    while (true) {
        if (std::chrono::steady_clock::now()-began>std::chrono::seconds(30))
            throw std::runtime_error("GitHub update check exceeded its response-reading time budget. Try again later.");
        DWORD received=0;
        if (!WinHttpReadData(request.value,buffer.data(),static_cast<DWORD>(buffer.size()),&received)) failed("read response");
        if (!received) break;
        if (received>maximumReleaseResponse-response.body.size())
            throw std::runtime_error("GitHub release response exceeded 1 MiB.");
        response.body.append(buffer.data(),received);
    }
    return response;
}
}
#else
namespace arces {
ReleaseResponse fetchLatestRelease() {
    throw std::runtime_error("check-update currently supports Windows. Visit https://github.com/RipLiquid/ARCES/releases on this platform.");
}
}
#endif
