// OpenTGA: native desktop program (Windows; Linux build for tests). One executable, no installation, no browser.
// Window: GLFW. Interface: Dear ImGui. Drawings: NanoVG. 3D: OpenGL 3.3. Engine scripts: QuickJS (calculation, routing, editor logic).
#define GLAD_GL_IMPLEMENTATION
#include "glad/gl.h"
#ifndef GLFW_INCLUDE_NONE
#define GLFW_INCLUDE_NONE
#endif
#include "GLFW/glfw3.h"
#include "imgui.h"
#include "imgui_internal.h"
#include "backends/imgui_impl_glfw.h"
#include "backends/imgui_impl_opengl3.h"
#include "nanovg.h"
#define NANOVG_GL3_IMPLEMENTATION
#include "nanovg_gl.h"
extern "C" {
#include "quickjs.h"
}
#define STB_IMAGE_WRITE_IMPLEMENTATION
#define STBI_WRITE_NO_STDIO
#include "stb_image_write.h"
#include "stb_image.h"
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <functional>
#include <fstream>
#include <map>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <commdlg.h>
#include <shellapi.h>
#define GLFW_EXPOSE_NATIVE_WIN32
#include "GLFW/glfw3native.h"
#else
#include <unistd.h>
#endif
namespace fs = std::filesystem;
using std::string; using std::vector;
#include "assets.h"

static GLFWwindow *win; static NVGcontext *vg; static JSRuntime *rt; static JSContext *cx; static JSValue G;
static fs::path dataDir; static bool dataOk = true; static string logBuf; static int fontReg, fontSemi, fontBold; static ImFont *uiReg, *uiSemi;
static float ui = 1.0f; static string lang = "de"; static string shotPath; static bool testMode = false; static bool wantQuit = false;

static string u8(const fs::path &p) { auto s = p.u8string(); return string((const char *)s.data(), s.size()); }
static fs::path pth(const string &s) { return fs::path(std::u8string((const char8_t *)s.data(), s.size())); }
static double nowMs() { static auto t0 = std::chrono::steady_clock::now(); return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count(); }
static void logMsg(const string &s) { if (testMode) { fprintf(stderr, "%s\n", s.c_str()); return; } std::ofstream f(dataDir / "opentga.log", std::ios::app | std::ios::binary); f << s << "\n"; }
static bool readFile(const fs::path &p, string &out) { std::ifstream f(p, std::ios::binary); if (!f) return false; out.assign(std::istreambuf_iterator<char>(f), {}); return true; }
// write next to the target first, then replace: a pulled-out stick never leaves half a file
static bool writeFile(const fs::path &p, const char *d, size_t n) {
  std::error_code ec; fs::path t = p; t += ".neu"; { std::ofstream f(t, std::ios::binary | std::ios::trunc); if (!f) return false; f.write(d, (std::streamsize)n); f.flush(); if (!f) return false; }
  fs::rename(t, p, ec); if (ec) { fs::remove(p, ec); fs::rename(t, p, ec); } return !ec;
}

// ---------------------------------------------------------------- native dialogs
#ifdef _WIN32
static std::wstring wide(const string &s) { int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), 0, 0); std::wstring w(n, 0); MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), w.data(), n); return w; }
static string dlg(bool save, const string &name, const string &ext) {
  wchar_t buf[4096] = {}; wcsncpy(buf, wide(name).c_str(), 4000); std::wstring e = wide(ext), flt = e.empty() ? L"" : (L"*." + e); if (!flt.empty()) { flt += L'\0'; flt += L"*." + e; flt += L'\0'; } flt += L"*.*"; flt += L'\0'; flt += L"*.*"; flt += L'\0'; flt += L'\0';
  OPENFILENAMEW o = {}; o.lStructSize = sizeof o; o.hwndOwner = glfwGetWin32Window(win); o.lpstrFilter = flt.c_str(); o.lpstrFile = buf; o.nMaxFile = 4096; o.lpstrDefExt = e.empty() ? nullptr : e.c_str();
  o.Flags = OFN_EXPLORER | OFN_NOCHANGEDIR | OFN_HIDEREADONLY | (save ? OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST : OFN_FILEMUSTEXIST);
  if (!(save ? GetSaveFileNameW(&o) : GetOpenFileNameW(&o))) return ""; return u8(fs::path(buf));
}
static void fatal(const string &m) { MessageBoxW(nullptr, wide(m).c_str(), L"OpenTGA", MB_ICONERROR); exit(1); }
#else
static string dlg(bool save, const string &name, const string &) { const char *e = getenv(save ? "OTGA_SAVE" : "OTGA_OPEN"); return !e ? "" : save ? string(e) + "/" + name : string(e); }
static void fatal(const string &m) { fprintf(stderr, "%s\n", m.c_str()); exit(1); }
#endif

// ---------------------------------------------------------------- drawing: command buffer of the 2D recorder -> NanoVG
struct FBO { GLuint fb = 0, tex = 0, rb = 0, msfb = 0, msc = 0, msd = 0; int w = 0, h = 0; };
static void fboSize(FBO &f, int w, int h, bool ms) {
  if (f.w == w && f.h == h) return; if (f.fb) { glDeleteFramebuffers(1, &f.fb); glDeleteTextures(1, &f.tex); glDeleteRenderbuffers(1, &f.rb); } if (f.msfb) { glDeleteFramebuffers(1, &f.msfb); glDeleteRenderbuffers(1, &f.msc); glDeleteRenderbuffers(1, &f.msd); } f = FBO(); f.w = w; f.h = h;
  glGenTextures(1, &f.tex); glBindTexture(GL_TEXTURE_2D, f.tex); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, w, h, 0, GL_RGBA, GL_UNSIGNED_BYTE, nullptr); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
  glGenRenderbuffers(1, &f.rb); glBindRenderbuffer(GL_RENDERBUFFER, f.rb); glRenderbufferStorage(GL_RENDERBUFFER, GL_DEPTH24_STENCIL8, w, h);
  glGenFramebuffers(1, &f.fb); glBindFramebuffer(GL_FRAMEBUFFER, f.fb); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, f.tex, 0); glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_STENCIL_ATTACHMENT, GL_RENDERBUFFER, f.rb);
  if (ms) { GLint mx = 0; glGetIntegerv(GL_MAX_SAMPLES, &mx); int s = mx < 4 ? mx : 4; glGenRenderbuffers(1, &f.msc); glBindRenderbuffer(GL_RENDERBUFFER, f.msc); glRenderbufferStorageMultisample(GL_RENDERBUFFER, s, GL_RGBA8, w, h); glGenRenderbuffers(1, &f.msd); glBindRenderbuffer(GL_RENDERBUFFER, f.msd); glRenderbufferStorageMultisample(GL_RENDERBUFFER, s, GL_DEPTH24_STENCIL8, w, h);
    glGenFramebuffers(1, &f.msfb); glBindFramebuffer(GL_FRAMEBUFFER, f.msfb); glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_RENDERBUFFER, f.msc); glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_STENCIL_ATTACHMENT, GL_RENDERBUFFER, f.msd); }
  glBindFramebuffer(GL_FRAMEBUFFER, 0);
}
typedef vector<float> Buf; typedef vector<string> Strs;
struct Pt { float x, y; }; struct Sub { vector<Pt> p; bool closed = false; };
static int faceOf(float w) { return w >= 650 ? fontBold : w >= 500 ? fontSemi : fontReg; }
static std::map<string, int> gradImg;
static void drawCmds(const Buf &b, const Strs &st, const float base[6]) {
  float M[6]; memcpy(M, base, sizeof M); vector<Sub> P; NVGcolor fc = nvgRGB(0, 0, 0), sc = fc; NVGpaint fp; bool paint = false; nvgResetTransform(vg); nvgResetScissor(vg);
  auto T = [&](float x, float y) { return Pt{M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]}; }; auto scale = [&] { return sqrtf(fabsf(M[0] * M[3] - M[1] * M[2])); };
  auto add = [&](Pt q) { if (P.empty()) P.push_back({}); P.back().p.push_back(q); };
  auto arc = [&](float x, float y, float rx, float ry, float rot, float a0, float a1, bool ccw) { const float TP = 6.2831853f; float d = a1 - a0; if (!ccw) { if (d >= TP) d = TP; else { d = fmodf(d, TP); if (d < 0) d += TP; } } else { if (-d >= TP) d = -TP; else { d = fmodf(d, TP); if (d > 0) d -= TP; } }
    int n = (int)std::min(96.f, std::max(6.f, fabsf(d) * sqrtf(std::max(rx, ry) * scale()) * 1.6f)); float c = cosf(rot), s = sinf(rot); for (int i = 0; i <= n; i++) { float a = a0 + d * i / n, u = cosf(a) * rx, v = sinf(a) * ry; add(T(x + c * u - s * v, y + s * u + c * v)); } };
  auto sendFill = [&](const vector<Sub> &Q) { nvgBeginPath(vg); bool any = false; for (auto &s : Q) if (s.p.size() > 2) { any = true; nvgMoveTo(vg, s.p[0].x, s.p[0].y); for (size_t i = 1; i < s.p.size(); i++) nvgLineTo(vg, s.p[i].x, s.p[i].y); nvgClosePath(vg); } if (!any) return; if (paint) nvgFillPaint(vg, fp); else nvgFillColor(vg, fc); nvgFill(vg); };
  auto sendStroke = [&](const vector<Sub> &Q, float lw, int cap, int jn, const float *ds, int nd) {
    float k = scale(), w = lw * k; nvgStrokeWidth(vg, w); nvgLineCap(vg, cap == 1 ? NVG_ROUND : cap == 2 ? NVG_SQUARE : NVG_BUTT); nvgLineJoin(vg, jn == 1 ? NVG_ROUND : jn == 2 ? NVG_BEVEL : NVG_MITER); nvgStrokeColor(vg, sc); nvgBeginPath(vg); int cnt = 0; float tot = 0; for (int i = 0; i < nd; i++) tot += ds[i] * k;
    auto flush = [&] { if (cnt) nvgStroke(vg); nvgBeginPath(vg); cnt = 0; };
    for (auto &s : Q) { if (s.p.size() < 2) continue;
      if (nd == 0 || tot < 0.7f) { nvgMoveTo(vg, s.p[0].x, s.p[0].y); for (size_t i = 1; i < s.p.size(); i++) nvgLineTo(vg, s.p[i].x, s.p[i].y); if (s.closed) nvgClosePath(vg); if (++cnt > 300) flush(); continue; }
      vector<Pt> q = s.p; if (s.closed) q.push_back(q[0]); int di = 0; float left = ds[0] * k; bool on = true; nvgMoveTo(vg, q[0].x, q[0].y); int guard = 0;
      for (size_t i = 1; i < q.size() && guard < 20000; i++) { Pt a = q[i - 1], c = q[i]; float L = hypotf(c.x - a.x, c.y - a.y), u = 0; while (L - u > left && guard++ < 20000) { u += left; Pt m{a.x + (c.x - a.x) * u / L, a.y + (c.y - a.y) * u / L}; if (on) nvgLineTo(vg, m.x, m.y); else nvgMoveTo(vg, m.x, m.y); on = !on; di = (di + 1) % nd; left = std::max(0.05f, ds[di] * k); if (++cnt > 400) { flush(); nvgMoveTo(vg, m.x, m.y); } } left -= L - u; if (on) nvgLineTo(vg, c.x, c.y); } cnt++; }
    flush(); };
  size_t i = 0, n = b.size(); vector<std::tuple<size_t, int>> dummy; int soff = 0; float keep[6]; size_t subEnd = 0; bool sub = false; float B2[6]; memcpy(B2, base, sizeof B2);
  while (i < n) { if (sub && i >= subEnd) { sub = false; soff = 0; memcpy(B2, base, sizeof B2); memcpy(M, keep, sizeof M); nvgResetScissor(vg); }
    int op = (int)b[i++]; const float *v = b.data() + i;
    switch (op) {
    case 1: P.push_back({}); add(T(v[0], v[1])); i += 2; break; case 2: add(T(v[0], v[1])); i += 2; break;
    case 3: { if (P.empty()) add(T(v[0], v[1])); Pt a = P.back().p.back(), p1 = T(v[0], v[1]), p2 = T(v[2], v[3]), p3 = T(v[4], v[5]); float L = hypotf(p1.x - a.x, p1.y - a.y) + hypotf(p2.x - p1.x, p2.y - p1.y) + hypotf(p3.x - p2.x, p3.y - p2.y); int m = (int)std::min(40.f, std::max(4.f, sqrtf(L) * 1.3f)); for (int k = 1; k <= m; k++) { float t = (float)k / m, r = 1 - t, c0 = r * r * r, c1 = 3 * r * r * t, c2 = 3 * r * t * t, c3 = t * t * t; add({a.x * c0 + p1.x * c1 + p2.x * c2 + p3.x * c3, a.y * c0 + p1.y * c1 + p2.y * c2 + p3.y * c3}); } i += 6; break; }
    case 5: arc(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7] > 0); i += 8; break;
    case 6: if (!P.empty()) { P.back().closed = true; Pt a = P.back().p.empty() ? Pt{0, 0} : P.back().p[0]; (void)a; } break;
    case 7: P.clear(); break;
    case 8: { const float *A = B2; float m[6]; m[0] = A[0] * v[0] + A[2] * v[1]; m[1] = A[1] * v[0] + A[3] * v[1]; m[2] = A[0] * v[2] + A[2] * v[3]; m[3] = A[1] * v[2] + A[3] * v[3]; m[4] = A[0] * v[4] + A[2] * v[5] + A[4]; m[5] = A[1] * v[4] + A[3] * v[5] + A[5]; memcpy(M, m, sizeof M); i += 6; break; }
    case 9: sendFill(P); break;
    case 10: { int nd = (int)v[3]; sendStroke(P, v[0], (int)v[1], (int)v[2], v + 4, nd); i += 4 + nd; break; }
    case 11: fc = nvgRGBAf(v[0], v[1], v[2], v[3]); paint = false; i += 4; break; case 12: sc = nvgRGBAf(v[0], v[1], v[2], v[3]); i += 4; break;
    case 13: { int si = (int)v[0] + soff; if (si >= 0 && si < (int)st.size() && !st[si].empty()) { nvgSave(vg); nvgTransform(vg, M[0], M[1], M[2], M[3], M[4], M[5]); nvgFontFaceId(vg, faceOf(v[4])); nvgFontSize(vg, v[3]); int al = v[5] == 1 ? NVG_ALIGN_CENTER : v[5] == 2 ? NVG_ALIGN_RIGHT : NVG_ALIGN_LEFT; al |= v[6] == 1 ? NVG_ALIGN_TOP : v[6] == 2 ? NVG_ALIGN_MIDDLE : v[6] == 3 ? NVG_ALIGN_BOTTOM : NVG_ALIGN_BASELINE; nvgTextAlign(vg, al); nvgFillColor(vg, nvgRGBAf(v[7], v[8], v[9], v[10]));
        if (v[11] > 0) { float o = v[11] * 0.42f; for (int k = 0; k < 8; k++) nvgText(vg, v[1] + cosf(k * 0.7854f) * o, v[2] + sinf(k * 0.7854f) * o, st[si].c_str(), nullptr); } else nvgText(vg, v[1], v[2], st[si].c_str(), nullptr); nvgRestore(vg); } i += 12; break; }
    case 14: nvgScissor(vg, v[0] * B2[0] + B2[4], v[1] * B2[3] + B2[5], v[2] * B2[0], v[3] * B2[3]); i += 4; break; case 15: nvgResetScissor(vg); break;
    case 17: { int w = 12, h = 12; nvgImageSize(vg, (int)v[0], &w, &h); fp = nvgImagePattern(vg, 0, 0, (float)w / 2, (float)h / 2, 0, (int)v[0], 1); paint = true; i++; break; }
    case 18: { int ns = (int)v[4]; const float *s = v + 5; string key((const char *)s, ns * 5 * sizeof(float)); auto it = gradImg.find(key); if (it == gradImg.end()) { unsigned char px[256 * 4]; for (int x = 0; x < 256; x++) { float t = x / 255.f; int k = 0; while (k < ns - 1 && s[(k + 1) * 5] < t) k++; const float *a = s + k * 5, *c = s + std::min(k + 1, ns - 1) * 5; float u = c[0] > a[0] ? std::min(1.f, std::max(0.f, (t - a[0]) / (c[0] - a[0]))) : 0; for (int j = 0; j < 4; j++) px[x * 4 + j] = (unsigned char)(255 * (a[1 + j] + (c[1 + j] - a[1 + j]) * u)); } it = gradImg.emplace(key, nvgCreateImageRGBA(vg, 256, 1, 0, px)).first; }
      Pt a = T(v[0], v[1]), c = T(v[2], v[3]); float L = std::max(0.01f, hypotf(c.x - a.x, c.y - a.y)), ang = atan2f(c.y - a.y, c.x - a.x); fp = nvgImagePattern(vg, a.x + sinf(ang) * 5000, a.y - cosf(ang) * 5000, L, 10000, ang, it->second, 1); paint = true; i += 5 + ns * 5; break; }
    case 20: case 21: { vector<Sub> Q(1); Q[0].closed = true; Q[0].p = {T(v[0], v[1]), T(v[0] + v[2], v[1]), T(v[0] + v[2], v[1] + v[3]), T(v[0], v[1] + v[3])}; if (op == 20) { sendFill(Q); i += 4; } else { int nd = (int)v[5]; sendStroke(Q, v[4], 0, 0, v + 6, nd); i += 6 + nd; } break; }
    case 22: { sub = true; memcpy(keep, M, sizeof M); soff = (int)v[4]; subEnd = i + 5 + (size_t)v[3]; float m[6] = {v[2], 0, 0, v[2], v[0], v[1]}; memcpy(B2, m, sizeof B2); i += 5; break; }
    default: logMsg("bad drawing op " + std::to_string(op)); return; }
  }
  nvgResetScissor(vg);
}
static void paintTo(FBO &f, const Buf &b, const Strs &s, float cw, float ch, float k, bool clear = true, NVGcolor bg = nvgRGBA(0, 0, 0, 0)) {
  int w = std::max(1, (int)(cw * k + .5f)), h = std::max(1, (int)(ch * k + .5f)); fboSize(f, w, h, false); glBindFramebuffer(GL_FRAMEBUFFER, f.fb); glViewport(0, 0, w, h); glDisable(GL_SCISSOR_TEST); glColorMask(1, 1, 1, 1); glDepthMask(1); glStencilMask(0xff);
  if (clear) { glClearColor(bg.r * bg.a, bg.g * bg.a, bg.b * bg.a, bg.a); glClear(GL_COLOR_BUFFER_BIT | GL_STENCIL_BUFFER_BIT | GL_DEPTH_BUFFER_BIT); }
  double q0 = nowMs(); nvgBeginFrame(vg, cw, ch, k); const float I[6] = {1, 0, 0, 1, 0, 0}; drawCmds(b, s, I); double q1 = nowMs(); nvgEndFrame(vg); if (testMode && b.size() > 9000) { static int c = 0; if (c++ % 5 == 0) logMsg("paint cpu " + std::to_string(q1 - q0).substr(0, 5) + " submit " + std::to_string(nowMs() - q1).substr(0, 5) + " floats " + std::to_string(b.size())); } glBindFramebuffer(GL_FRAMEBUFFER, 0);
}

// ---------------------------------------------------------------- 3D
static struct { GLuint prog = 0, vao = 0; std::map<string, GLint> loc; std::map<int, GLuint> buf; FBO fbo; bool drew = false; int w = 0, h = 0; } g3;
static GLuint shader(GLenum t, string s) { GLuint o = glCreateShader(t); const char *p = s.c_str(); glShaderSource(o, 1, &p, nullptr); glCompileShader(o); GLint ok; glGetShaderiv(o, GL_COMPILE_STATUS, &ok); if (!ok) { char l[1000]; glGetShaderInfoLog(o, 1000, nullptr, l); logMsg(string("shader: ") + l); } return o; }
static void repl(string &s, const string &a, const string &b) { for (size_t i = 0; (i = s.find(a, i)) != string::npos; i += b.size()) s.replace(i, a.size(), b); }

// ---------------------------------------------------------------- script engine glue
static string jstr(JSContext *c, JSValueConst v) { size_t n; const char *s = JS_ToCStringLen(c, &n, v); if (!s) return ""; string r(s, n); JS_FreeCString(c, s); return r; }
static double jnum(JSContext *c, JSValueConst v) { double d = 0; JS_ToFloat64(c, &d, v); return d; }
static JSValue js(const string &s) { return JS_NewStringLen(cx, s.data(), s.size()); }
static void jsErr(JSContext *c) { JSValue e = JS_GetException(c); string m = jstr(c, e); JSValue s = JS_GetPropertyStr(c, e, "stack"); if (!JS_IsUndefined(s)) m += "\n" + jstr(c, s); JS_FreeValue(c, s); JS_FreeValue(c, e); logMsg("script error: " + m); }
static JSValue call(const char *fn, vector<JSValue> a = {}) { JSValue f = JS_GetPropertyStr(cx, G, fn), r = JS_Call(cx, f, G, (int)a.size(), a.data()); for (auto &x : a) JS_FreeValue(cx, x); JS_FreeValue(cx, f); if (JS_IsException(r)) { jsErr(cx); return JS_UNDEFINED; } return r; }
static void run(const char *fn, vector<JSValue> a = {}) { JS_FreeValue(cx, call(fn, a)); }
static JSValue N(double d) { return JS_NewFloat64(cx, d); }
static Buf toBuf(JSValueConst v) { size_t n = 0; uint8_t *p = JS_GetArrayBuffer(cx, &n, v); Buf b(n / 4); if (p && n) memcpy(b.data(), p, n / 4 * 4); return b; }
static Strs toStrs(JSValueConst v) { Strs s; JSValue l = JS_GetPropertyStr(cx, v, "length"); int n = (int)jnum(cx, l); JS_FreeValue(cx, l); s.reserve(n); for (int i = 0; i < n; i++) { JSValue e = JS_GetPropertyUint32(cx, v, i); s.push_back(jstr(cx, e)); JS_FreeValue(cx, e); } return s; }
#define FN(name) static JSValue name(JSContext *c, JSValueConst, int n, JSValueConst *a)
static int focusReq = 0, scrollReq = 0;
FN(f_now) { return JS_NewFloat64(c, nowMs()); }
FN(f_log) { logMsg(jstr(c, a[0])); return JS_UNDEFINED; }
static fs::path keyFile(const string &k) { string s; for (char ch : k) s += isalnum((unsigned char)ch) || ch == '_' ? ch : '-'; return dataDir / (s + ".json"); }
FN(f_load) { string s; return readFile(keyFile(jstr(c, a[0])), s) && !s.empty() ? JS_NewStringLen(c, s.data(), s.size()) : JS_NULL; }
FN(f_store) { string s = jstr(c, a[1]); bool ok = writeFile(keyFile(jstr(c, a[0])), s.data(), s.size()); if (!ok) dataOk = false; return JS_NewBool(c, ok); }
FN(f_utf8) { string s = jstr(c, a[0]); return JS_NewArrayBufferCopy(c, (const uint8_t *)s.data(), s.size()); }
static bool validUtf8(const uint8_t *p, size_t n) { for (size_t i = 0; i < n;) { int k = p[i] < 0x80 ? 0 : (p[i] >> 5) == 6 ? 1 : (p[i] >> 4) == 14 ? 2 : (p[i] >> 3) == 30 ? 3 : -1; if (k < 0 || i + k >= n + (k == 0)) return false; for (int j = 1; j <= k; j++) if ((p[i + j] & 0xC0) != 0x80) return false; i += k + 1; } return true; }
FN(f_decode) { size_t len; uint8_t *p = JS_GetArrayBuffer(c, &len, a[0]); if (!p) return JS_NewString(c, ""); if (len > 2 && p[0] == 0xEF && p[1] == 0xBB && p[2] == 0xBF) { p += 3; len -= 3; } if (JS_ToBool(c, a[1])) return validUtf8(p, len) ? JS_NewStringLen(c, (char *)p, len) : JS_NULL;
  static const uint16_t hi[32] = {0x20AC, 0x81, 0x201A, 0x192, 0x201E, 0x2026, 0x2020, 0x2021, 0x2C6, 0x2030, 0x160, 0x2039, 0x152, 0x8D, 0x17D, 0x8F, 0x90, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x2DC, 0x2122, 0x161, 0x203A, 0x153, 0x9D, 0x17E, 0x178};
  string s; for (size_t i = 0; i < len; i++) { unsigned u = p[i]; if (u >= 0x80 && u < 0xA0) u = hi[u - 0x80]; if (u < 0x80) s += (char)u; else if (u < 0x800) { s += (char)(0xC0 | u >> 6); s += (char)(0x80 | (u & 63)); } else { s += (char)(0xE0 | u >> 12); s += (char)(0x80 | ((u >> 6) & 63)); s += (char)(0x80 | (u & 63)); } } return JS_NewStringLen(c, s.data(), s.size()); }
FN(f_clip) { glfwSetClipboardString(win, jstr(c, a[0]).c_str()); return JS_UNDEFINED; }
FN(f_open) { string acc = jstr(c, a[0]), p = dlg(false, "", acc.find("dxf") != string::npos ? "dxf" : "json"), d; if (p.empty() || !readFile(pth(p), d)) return JS_NULL; JSValue o = JS_NewObject(c); JS_SetPropertyStr(c, o, "path", JS_NewString(c, p.c_str())); JS_SetPropertyStr(c, o, "name", JS_NewString(c, u8(pth(p).filename()).c_str())); JS_SetPropertyStr(c, o, "data", JS_NewArrayBufferCopy(c, (const uint8_t *)d.data(), d.size())); return o; }
FN(f_save) { string nm = jstr(c, a[0]); size_t k = nm.rfind('.'); string p = dlg(true, nm, k == string::npos ? "" : nm.substr(k + 1)); if (p.empty()) return JS_NULL; size_t len; uint8_t *d = JS_GetArrayBuffer(c, &len, a[1]); return writeFile(pth(p), (char *)d, len) ? JS_NewString(c, p.c_str()) : JS_FALSE; }
FN(f_write) { size_t len; uint8_t *d = JS_GetArrayBuffer(c, &len, a[1]); return JS_NewBool(c, writeFile(pth(jstr(c, a[0])), (char *)d, len)); }
FN(f_measure) { string s = jstr(c, a[0]); nvgResetTransform(vg); nvgFontFaceId(vg, faceOf((float)jnum(c, a[2]))); nvgFontSize(vg, (float)jnum(c, a[1])); nvgTextAlign(vg, NVG_ALIGN_LEFT); return JS_NewFloat64(c, nvgTextBounds(vg, 0, 0, s.c_str(), nullptr, nullptr)); }
FN(f_pattern) { Buf b = toBuf(a[0]); float w = (float)jnum(c, a[1]), h = (float)jnum(c, a[2]); FBO f; paintTo(f, b, {}, w, h, 2); vector<unsigned char> px(f.w * f.h * 4), q(px.size()); glBindFramebuffer(GL_FRAMEBUFFER, f.fb); glReadPixels(0, 0, f.w, f.h, GL_RGBA, GL_UNSIGNED_BYTE, px.data()); glBindFramebuffer(GL_FRAMEBUFFER, 0); for (int y = 0; y < f.h; y++) memcpy(&q[y * f.w * 4], &px[(f.h - 1 - y) * f.w * 4], f.w * 4); return JS_NewInt32(c, nvgCreateImageRGBA(vg, f.w, f.h, NVG_IMAGE_REPEATX | NVG_IMAGE_REPEATY | NVG_IMAGE_PREMULTIPLIED, q.data())); }
static vector<unsigned char> pngOf(FBO &f) { vector<unsigned char> px(f.w * f.h * 4), out; glBindFramebuffer(GL_FRAMEBUFFER, f.fb); glPixelStorei(GL_PACK_ALIGNMENT, 1); glReadPixels(0, 0, f.w, f.h, GL_RGBA, GL_UNSIGNED_BYTE, px.data()); glBindFramebuffer(GL_FRAMEBUFFER, 0); stbi_flip_vertically_on_write(1); stbi_write_png_to_func([](void *o, void *d, int n) { auto v = (vector<unsigned char> *)o; v->insert(v->end(), (unsigned char *)d, (unsigned char *)d + n); }, &out, f.w, f.h, 4, px.data(), f.w * 4); return out; }
FN(f_png) { FBO f; paintTo(f, toBuf(a[0]), toStrs(a[1]), (float)jnum(c, a[2]), (float)jnum(c, a[3]), 1, true, nvgRGB(255, 255, 255)); auto p = pngOf(f); glDeleteFramebuffers(1, &f.fb); glDeleteTextures(1, &f.tex); glDeleteRenderbuffers(1, &f.rb); return JS_NewArrayBufferCopy(c, p.data(), p.size()); }
FN(f_focus) { focusReq = (int)jnum(c, a[0]); return JS_UNDEFINED; }
FN(f_scroll) { scrollReq = (int)jnum(c, a[0]); return JS_UNDEFINED; }
FN(f_g3prog) { string v = jstr(c, a[0]), f = jstr(c, a[1]); repl(v, "attribute ", "in "); repl(v, "varying ", "out "); repl(f, "precision mediump float;", ""); repl(f, "varying ", "in "); repl(f, "gl_FragColor", "oC"); GLuint p = glCreateProgram(); glAttachShader(p, shader(GL_VERTEX_SHADER, "#version 330 core\n" + v)); glAttachShader(p, shader(GL_FRAGMENT_SHADER, "#version 330 core\nout vec4 oC;\n" + f)); glBindAttribLocation(p, 0, "aP"); glBindAttribLocation(p, 1, "aN"); glBindAttribLocation(p, 2, "aC"); glLinkProgram(p); g3.prog = p; g3.loc.clear(); if (!g3.vao) glGenVertexArrays(1, &g3.vao); return JS_UNDEFINED; }
FN(f_g3uni) { string k = jstr(c, a[0]); auto it = g3.loc.find(k); if (it == g3.loc.end()) it = g3.loc.emplace(k, glGetUniformLocation(g3.prog, k.c_str())).first; float v[16]; for (int i = 1; i < n && i <= 16; i++) v[i - 1] = (float)jnum(c, a[i]); glUseProgram(g3.prog); if (n == 2) glUniform1f(it->second, v[0]); else if (n == 4) glUniform3f(it->second, v[0], v[1], v[2]); else if (n == 5) glUniform4f(it->second, v[0], v[1], v[2], v[3]); else glUniformMatrix4fv(it->second, 1, GL_FALSE, v); return JS_UNDEFINED; }
FN(f_g3data) { size_t len; uint8_t *d = JS_GetArrayBuffer(c, &len, a[1]); GLuint &b = g3.buf[(int)jnum(c, a[0])]; if (!b) glGenBuffers(1, &b); glBindBuffer(GL_ARRAY_BUFFER, b); glBufferData(GL_ARRAY_BUFFER, len, d, GL_STATIC_DRAW); return JS_UNDEFINED; }
FN(f_g3del) { auto it = g3.buf.find((int)jnum(c, a[0])); if (it != g3.buf.end()) { glDeleteBuffers(1, &it->second); g3.buf.erase(it); } return JS_UNDEFINED; }
FN(f_g3begin) { fboSize(g3.fbo, std::max(1, (int)jnum(c, a[0])), std::max(1, (int)jnum(c, a[1])), true); glBindFramebuffer(GL_FRAMEBUFFER, g3.fbo.msfb); glViewport(0, 0, g3.fbo.w, g3.fbo.h); glDisable(GL_SCISSOR_TEST); glDisable(GL_CULL_FACE); glDisable(GL_STENCIL_TEST); glEnable(GL_DEPTH_TEST); glDepthFunc(GL_LESS); glEnable(GL_BLEND); glBlendFuncSeparate(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA, GL_ONE, GL_ONE_MINUS_SRC_ALPHA); glColorMask(1, 1, 1, 1); glDepthMask(1); glBindVertexArray(g3.vao); g3.drew = true; return JS_UNDEFINED; }
FN(f_g3clear) { glClearColor((float)jnum(c, a[0]), (float)jnum(c, a[1]), (float)jnum(c, a[2]), 1); glDepthMask(1); glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT); return JS_UNDEFINED; }
FN(f_g3depth) { glDepthMask(JS_ToBool(c, a[0])); return JS_UNDEFINED; }
FN(f_g3draw) { glUseProgram(g3.prog); glBindVertexArray(g3.vao); glBindBuffer(GL_ARRAY_BUFFER, g3.buf[(int)jnum(c, a[0])]); for (int i = 0; i < 3; i++) { glEnableVertexAttribArray(i); glVertexAttribPointer(i, 3, GL_FLOAT, GL_FALSE, 36, (void *)(size_t)(12 * i)); } glDrawArrays((int)jnum(c, a[1]) == 4 ? GL_TRIANGLES : GL_LINES, (int)jnum(c, a[2]), (int)jnum(c, a[3])); return JS_UNDEFINED; }

// routing of all services runs in a second engine on its own thread, the window stays responsive
static struct { std::thread th; std::atomic<int> st{0}; string in, out; } wk;
static void workMain() { JSRuntime *r = JS_NewRuntime(); JS_SetMaxStackSize(r, 4 << 20); JSContext *c = JS_NewContext(r); JSValue v = JS_Eval(c, (const char *)js_engine, js_engine_len, "engine.js", JS_EVAL_TYPE_GLOBAL);
  if (JS_IsException(v)) jsErr(c); JS_FreeValue(c, v); JSValue g = JS_GetGlobalObject(c), f = JS_GetPropertyStr(c, g, "__route"), s = JS_NewStringLen(c, wk.in.data(), wk.in.size()); v = JS_Call(c, f, g, 1, &s); if (JS_IsException(v)) { jsErr(c); wk.out = "null"; } else wk.out = jstr(c, v);
  JS_FreeValue(c, v); JS_FreeValue(c, s); JS_FreeValue(c, f); JS_FreeValue(c, g); JS_FreeContext(c); JS_FreeRuntime(r); wk.st = 2; glfwPostEmptyEvent(); }
FN(f_work) { if (wk.st) return JS_FALSE; if (wk.th.joinable()) wk.th.join(); wk.in = jstr(c, a[0]); wk.st = 1; wk.th = std::thread(workMain); return JS_TRUE; }
static void initJs() {
  rt = JS_NewRuntime(); JS_SetMaxStackSize(rt, 4 << 20); cx = JS_NewContext(rt); G = JS_GetGlobalObject(cx); JSValue o = JS_NewObject(cx);
  struct { const char *n; JSCFunction *f; int l; } F[] = {{"now", f_now, 0}, {"log", f_log, 1}, {"load", f_load, 1}, {"store", f_store, 2}, {"utf8", f_utf8, 1}, {"decode", f_decode, 2}, {"clip", f_clip, 1}, {"openDialog", f_open, 1}, {"saveDialog", f_save, 2}, {"write", f_write, 2}, {"measure", f_measure, 3}, {"pattern", f_pattern, 3}, {"canvasPNG", f_png, 4}, {"focus", f_focus, 1}, {"scrollTo", f_scroll, 1}, {"gl3Program", f_g3prog, 2}, {"gl3Uniform", f_g3uni, 2}, {"gl3Data", f_g3data, 2}, {"gl3Delete", f_g3del, 1}, {"gl3Begin", f_g3begin, 2}, {"gl3Clear", f_g3clear, 3}, {"gl3Depth", f_g3depth, 1}, {"gl3Draw", f_g3draw, 4}, {"work", f_work, 1}};
  for (auto &f : F) JS_SetPropertyStr(cx, o, f.n, JS_NewCFunction(cx, f.f, f.n, f.l)); JS_SetPropertyStr(cx, o, "lang", js(lang)); JS_SetPropertyStr(cx, G, "native", o);
  struct { const unsigned char *p; size_t n; const char *f; } S[] = {{js_host, js_host_len, "host.js"}, {js_engine, js_engine_len, "engine.js"}, {js_app, js_app_len, "app.js"}};
  for (auto &s : S) { JSValue v = JS_Eval(cx, (const char *)s.p, s.n, s.f, JS_EVAL_TYPE_GLOBAL); if (JS_IsException(v)) { jsErr(cx); if (testMode) exit(3); fatal(string("OpenTGA: ") + s.f + "\n" + u8(dataDir / "opentga.log")); } JS_FreeValue(cx, v); }
}

// ---------------------------------------------------------------- panels: element tree -> Dear ImGui
struct Node { int uid = 0; string tag, id, cls, text, ex, title, act, col; int fl = 0; vector<Node> k; bool has(const char *c) const { size_t n = strlen(c), i = 0; while ((i = cls.find(c, i)) != string::npos) { if ((i == 0 || cls[i - 1] == ' ') && (i + n == cls.size() || cls[i + n] == ' ')) return true; i += n; } return false; } bool hidden() const { return fl & 1; } bool off() const { return fl & 2; } };
static std::map<string, Node> tree;
static vector<string> split(const string &s, char d) { vector<string> r; size_t a = 0, b; while ((b = s.find(d, a)) != string::npos) { r.push_back(s.substr(a, b - a)); a = b + 1; } r.push_back(s.substr(a)); return r; }
static Node parseNode(const vector<string> &R, size_t &i) { Node n; auto f = split(R[i++], '\x1f'); f.resize(11); n.uid = atoi(f[0].c_str()); n.tag = f[1]; n.id = f[2]; n.cls = f[3]; n.fl = atoi(f[4].c_str()); n.text = f[5]; n.ex = f[6]; n.title = f[7]; n.act = f[8]; n.col = f[9]; int c = atoi(f[10].c_str()); for (int j = 0; j < c && i < R.size(); j++) n.k.push_back(parseNode(R, i)); return n; }
static const Node *find(const Node &n, const string &id) { if (n.id == id) return &n; for (auto &c : n.k) if (auto r = find(c, id)) return r; return nullptr; }
static const Node *byTag(const Node &n, const char *t) { if (n.tag == t) return &n; for (auto &c : n.k) if (auto r = byTag(c, t)) return r; return nullptr; }
static string txt(const Node &n) { if (n.tag.empty()) return n.text; if (n.tag == "br") return "\n"; string s; for (auto &c : n.k) s += txt(c); return s; }
static string trim(string s) { size_t a = s.find_first_not_of(" \n\t"), b = s.find_last_not_of(" \n\t"); return a == string::npos ? "" : s.substr(a, b - a + 1); }
static bool isWidget(const Node &n) { static const char *W[] = {"input", "select", "textarea", "button", "svg", "canvas", "table"}; for (auto w : W) if (n.tag == w) return true; for (auto &c : n.k) if (isWidget(c)) return true; return false; }
static const ImVec4 cInk(.086f, .094f, .114f, 1), cSub(.357f, .384f, .44f, 1), cAcc(.024f, .55f, .66f, 1), cWarn(.72f, .43f, 0, 1), cErr(.757f, .07f, .12f, 1), cOk(.1f, .5f, .216f, 1), cLine(.85f, .847f, .82f, 1);
static bool colOf(const string &s, ImVec4 &c) { if (s.find("warn") != string::npos) { c = cWarn; return true; } if (s.find("err") != string::npos) { c = cErr; return true; } if (s.find("--ok") != string::npos) { c = cOk; return true; } if (s.find("sub") != string::npos) { c = cSub; return true; }
  size_t h = s.find('#'); if (h != string::npos) { string x = s.substr(h + 1); unsigned v = (unsigned)strtoul(x.substr(0, 6).c_str(), nullptr, 16); if (x.find_first_not_of("0123456789abcdefABCDEF") == 3 || x.size() == 3) v = ((v >> 8 & 15) * 17) << 16 | ((v >> 4 & 15) * 17) << 8 | (v & 15) * 17; c = ImVec4((v >> 16 & 255) / 255.f, (v >> 8 & 255) / 255.f, (v & 255) / 255.f, 1); return true; }
  int r, g, b; size_t p = s.find("rgb"); if (p != string::npos && sscanf(s.c_str() + s.find('(', p), "(%d,%d,%d", &r, &g, &b) == 3) { c = ImVec4(r / 255.f, g / 255.f, b / 255.f, 1); return true; } return false; }
struct Img { FBO f; string key; int seen = 0; }; static std::map<string, Img> imgs; static int frameNo = 0;
static vector<std::function<void()>> later; // script calls after the interface is drawn (they may rebuild the tree)
static bool typing = false; static std::map<int, std::pair<string, string>> edits;
static void click(int uid) { later.push_back([uid] { run("__click", {N(uid)}); }); }
static void clickSel(const string &s) { later.push_back([s] { run("__clickSel", {js(s)}); }); }
static void change(int uid, const string &v, bool chk, bool commit = true) { later.push_back([=] { run("__change", {N(uid), js(v), JS_NewBool(cx, chk), JS_NewBool(cx, commit)}); }); }
static void tip(const Node &n) { if (!n.title.empty() && ImGui::IsItemHovered(ImGuiHoveredFlags_DelayNormal)) ImGui::SetTooltip("%s", n.title.c_str()); }
static ImTextureID drawing(const string &key, const string &ver, JSValue r, float w, float h) { Img &m = imgs[key]; if (JS_IsArray(r)) { JSValue a = JS_GetPropertyUint32(cx, r, 0), b = JS_GetPropertyUint32(cx, r, 1); paintTo(m.f, toBuf(a), toStrs(b), w, h, std::max(1.f, ui) * 1.5f); JS_FreeValue(cx, a); JS_FreeValue(cx, b); } JS_FreeValue(cx, r); m.key = ver; return (ImTextureID)(intptr_t)m.f.tex; }
static ImTextureID nodeImg(const Node &n, float w, float h) { string key = "n" + std::to_string(n.uid), ver = std::to_string((int)w) + "x" + std::to_string((int)h); Img &m = imgs[key]; m.seen = frameNo; if (m.key == ver && n.tag == "svg") return (ImTextureID)(intptr_t)m.f.tex; if (n.tag == "canvas" && m.key == ver && frameNo % 6) return (ImTextureID)(intptr_t)m.f.tex; return drawing(key, ver, call("__image", {N(n.uid), N(w), N(h)}), w, h); }
static void semi(float k = 1) { ImGui::PushFont(uiSemi, ImGui::GetStyle().FontSizeBase * k); }

static int L3();
static void widget(const Node &n, float w) {
  ImGui::PushID(n.uid); if (n.off()) ImGui::BeginDisabled();
  if (n.tag == "select") { string cur; auto o = split(n.ex, '\x1c'); for (auto &s : o) { auto p = split(s, '\x1d'); if (p.size() > 1 && p[0] == n.text) cur = p[1]; } ImGui::SetNextItemWidth(w); if (ImGui::BeginCombo("##s", cur.c_str())) { for (auto &s : o) { auto p = split(s, '\x1d'); if (p.size() < 2) continue; if (ImGui::Selectable((p[1] + "##" + p[0]).c_str(), p[0] == n.text)) change(n.uid, p[0], false); if (p[0] == n.text && ImGui::IsWindowAppearing()) ImGui::SetScrollHereY(); } ImGui::EndCombo(); } }
  else if (n.tag == "input" || n.tag == "textarea") { auto e = split(n.ex, '|'); e.resize(5);
    if (e[0] == "checkbox") { bool v = n.fl & 4; if (ImGui::Checkbox("##c", &v)) change(n.uid, v ? "1" : "0", true); }
    else if (e[0] == "range") { float v = (float)atof(n.text.c_str()), a = (float)atof(e[1].c_str()), b = (float)atof(e[2].c_str()); ImGui::SetNextItemWidth(w); if (ImGui::SliderFloat("##r", &v, a, b, "", ImGuiSliderFlags_NoInput)) { char t[40]; snprintf(t, 40, "%g", v); change(n.uid, t, false, false); } if (ImGui::IsItemDeactivatedAfterEdit()) change(n.uid, n.text, false); }
    else { auto &ed = edits[n.uid]; if (ed.second != n.text + "|" + e[4]) { ed.first = n.text; ed.second = n.text + "|" + e[4]; } bool ml = n.tag == "textarea", ro = n.id == "expTa"; char *buf; static vector<char> B; B.assign(std::max<size_t>(ed.first.size() + 4096, 8192), 0); memcpy(B.data(), ed.first.data(), ed.first.size()); buf = B.data();
      if (focusReq == n.uid) { ImGui::SetKeyboardFocusHere(); focusReq = 0; } bool ent; if (ml) ent = ImGui::InputTextMultiline("##t", buf, B.size(), ImVec2(w, ro ? 300 * ui : 74 * ui), ro ? ImGuiInputTextFlags_ReadOnly : 0) && false; else { ImGui::SetNextItemWidth(w); ent = ImGui::InputTextWithHint("##t", n.title.c_str(), buf, B.size(), ImGuiInputTextFlags_EnterReturnsTrue | (n.id == "lenIn" ? 0 : ImGuiInputTextFlags_AutoSelectAll)); }
      if (ImGui::IsItemActive()) { typing = true; ed.first = buf; if (ImGui::IsKeyPressed(ImGuiKey_Escape)) { int u = n.uid; ed.second.clear(); later.push_back([u] { run("__keyEl", {N(u), js("Escape")}); }); } }
      bool done = ImGui::IsItemDeactivatedAfterEdit(); string v = done || ent ? string(buf) : ""; if (done || ent) { ed.first = v; if (n.id == "lenIn" && ent) { int u = n.uid; later.push_back([u, v] { run("__change", {N(u), js(v), JS_FALSE, JS_FALSE}); run("__keyEl", {N(u), js("Enter")}); }); } else if (v != n.text) change(n.uid, v, false); } } }
  else if (n.tag == "button") { string t = trim(txt(n)); if (t == "⤢") t = L3() == 1 ? "Вписать" : L3() == 2 ? "Fit" : "Einpassen"; const Node *sv = byTag(n, "svg"); bool pri = n.has("pri") || (n.has("on") && !n.has("lys")), dan = n.has("danger"); if (pri) { ImGui::PushStyleColor(ImGuiCol_Button, cAcc); ImGui::PushStyleColor(ImGuiCol_ButtonHovered, ImVec4(.02f, .48f, .58f, 1)); ImGui::PushStyleColor(ImGuiCol_Text, ImVec4(1, 1, 1, 1)); } else if (dan) ImGui::PushStyleColor(ImGuiCol_Text, cErr);
    if (sv) { auto vb = split(sv->ex, '|'); float x, y, vw = 24, vh = 24; if (sscanf(vb[0].c_str(), "%f%*[ ,]%f%*[ ,]%f%*[ ,]%f", &x, &y, &vw, &vh) != 4) vw = vh = 24; float iw = w > 0 ? w : 44 * ui, ih = iw * vh / vw; if (ImGui::ImageButton("##i", nodeImg(*sv, iw, ih), ImVec2(iw, ih), ImVec2(0, 1), ImVec2(1, 0))) click(n.uid); }
    else if (ImGui::Button((t + "##b").c_str(), ImVec2(w > 0 ? w : 0, 0))) click(n.uid); if (pri) ImGui::PopStyleColor(3); else if (dan) ImGui::PopStyleColor(); }
  else if (n.tag == "svg" || n.tag == "canvas") { auto vb = split(n.ex, '|'); vb.resize(3); float x, y, vw = 0, vh = 0; if (sscanf(vb[0].c_str(), "%f%*[ ,]%f%*[ ,]%f%*[ ,]%f", &x, &y, &vw, &vh) != 4) { vw = w; vh = atof(vb[1].c_str()) > 0 ? (float)atof(vb[1].c_str()) * ui : 200 * ui; } float h = w * vh / vw; if (n.tag == "canvas") { ImVec2 p = ImGui::GetCursorScreenPos(); int u = n.uid; later.push_back([=] { run("__rectUid", {N(u), N(p.x), N(p.y), N(w), N(h)}); }); } ImGui::Image(nodeImg(n, w, h), ImVec2(w, h), ImVec2(0, 1), ImVec2(1, 0)); }
  tip(n); if (n.off()) ImGui::EndDisabled(); ImGui::PopID();
}
static void block(const Node &n);
static bool inlineTag(const Node &n) { static const char *I[] = {"", "b", "i", "em", "span", "small", "sub", "strong", "br", "a", "code"}; for (auto t : I) if (n.tag == t) return !isWidget(n); return false; }
static void flow(const Node &n) { string run; ImVec4 c; bool hc = false; auto fl = [&] { string t = trim(run); if (!t.empty()) { if (hc) ImGui::PushStyleColor(ImGuiCol_Text, c); ImGui::TextWrapped("%s", t.c_str()); if (hc) ImGui::PopStyleColor(); } run.clear(); hc = false; }; for (auto &k : n.k) { if (k.hidden()) continue; if (inlineTag(k)) { if (!k.col.empty() && trim(txt(k)).size() && colOf(k.col, c)) hc = true; run += txt(k); } else { fl(); block(k); } } fl(); }
static void cell(const Node &c, bool first, bool head) { float w = ImGui::GetContentRegionAvail().x; if (isWidget(c)) { for (auto &k : c.k) { if (k.tag == "input" || k.tag == "select") widget(k, std::max(w, 58 * ui)); else if (k.tag == "button") { if (&k != &c.k[0]) ImGui::SameLine(0, 2); widget(k, 0); } else block(k); } } else if (std::any_of(c.k.begin(), c.k.end(), [](const Node &k) { return k.has("sub"); })) { for (auto &k : c.k) { string t = trim(txt(k)); if (t.empty()) continue; if (k.tag == "b") semi(); else ImGui::PushStyleColor(ImGuiCol_Text, cSub); ImGui::TextWrapped("%s", t.c_str()); if (k.tag == "b") ImGui::PopFont(); else ImGui::PopStyleColor(); } } else { string t = trim(txt(c)); float tw = ImGui::CalcTextSize(t.c_str()).x; bool num = !first && !t.empty() && t.size() < 18 && (isdigit((unsigned char)t[0]) || t[0] == '-' || head); if (num && tw < w) ImGui::SetCursorPosX(ImGui::GetCursorPosX() + w - tw); if (byTag(c, "b") && !head) { semi(); ImGui::TextWrapped("%s", t.c_str()); ImGui::PopFont(); } else if (head) ImGui::TextUnformatted(t.c_str()); else ImGui::TextWrapped("%s", t.c_str()); } }
static void rows(const Node &n, vector<const Node *> &r) { for (auto &k : n.k) { if (k.tag == "tr") r.push_back(&k); else if (k.tag == "thead" || k.tag == "tbody" || k.tag == "tfoot") rows(k, r); } }
static void table(const Node &n) { vector<const Node *> R; rows(n, R); size_t C = 0; for (auto r : R) { size_t c = 0; for (auto &k : r->k) if (k.tag == "td" || k.tag == "th") c++; C = std::max(C, c); } if (!C || C > 60) return; vector<float> W(C, 0), Mx(C, 0); for (auto r : R) { size_t j = 0; for (auto &k : r->k) if (k.tag == "td" || k.tag == "th") { float w; if (isWidget(k)) { w = 0; for (auto &q : k.k) w += q.tag == "button" ? ImGui::CalcTextSize(trim(txt(q)).c_str()).x + 14 * ui : 74 * ui; } else w = ImGui::CalcTextSize(trim(txt(k)).c_str()).x; Mx[j] = std::max(Mx[j], w); W[j] = std::max(W[j], std::min(w, 170 * ui)); j++; } }
  ImGui::PushID(n.uid); ImGui::PushStyleVar(ImGuiStyleVar_CellPadding, ImVec2(5 * ui, 3 * ui)); float tot = 0; for (auto w : W) tot += w + 10 * ui; float av = ImGui::GetContentRegionAvail().x; bool sx = tot > av * 1.02f && C > 3; ImGuiTableFlags F = ImGuiTableFlags_BordersInnerH | ImGuiTableFlags_NoSavedSettings | (sx ? ImGuiTableFlags_ScrollX | ImGuiTableFlags_SizingFixedFit : ImGuiTableFlags_SizingStretchProp); float hgt = 0; if (sx) { for (size_t q = 0; q < R.size(); q++) hgt += ImGui::GetTextLineHeight() * 1.0f + 6 * ui; for (auto r : R) { float mx = 1; size_t j = 0; for (auto &k : r->k) if (k.tag == "td" || k.tag == "th") { if (!isWidget(k) && W[j] > 0) mx = std::max(mx, ceilf(ImGui::CalcTextSize(trim(txt(k)).c_str()).x / W[j])); else if (isWidget(k)) mx = std::max(mx, 1.6f); j++; } hgt += (mx - 1) * ImGui::GetTextLineHeight(); } hgt += 30 * ui; }
  if (ImGui::BeginTable("t", (int)C, F, ImVec2(0, hgt))) { for (size_t j = 0; j < C; j++) ImGui::TableSetupColumn("", sx ? ImGuiTableColumnFlags_WidthFixed : ImGuiTableColumnFlags_WidthStretch, std::max(18 * ui, W[j])); for (auto r : R) { ImGui::TableNextRow(); int j = 0; bool head = false; for (auto &k : r->k) if (k.tag == "th") head = true; if (r->has("hi")) ImGui::TableSetBgColor(ImGuiTableBgTarget_RowBg0, ImGui::GetColorU32(ImVec4(1, .82f, .25f, .35f)));
      for (auto &k : r->k) { if (k.tag != "td" && k.tag != "th") continue; ImGui::TableSetColumnIndex(j); if (j == 0 && (r->fl & 8)) { ImGui::PushID(r->uid); if (scrollReq == r->uid) { ImGui::SetScrollHereY(); scrollReq = 0; } if (ImGui::Selectable("##r", false, ImGuiSelectableFlags_SpanAllColumns | ImGuiSelectableFlags_AllowOverlap)) click(r->uid); ImGui::SameLine(0, 0); ImGui::PopID(); } if (head) { ImGui::PushStyleColor(ImGuiCol_Text, cSub); semi(.92f); } cell(k, j == 0, head); if (head) { ImGui::PopFont(); ImGui::PopStyleColor(); } j++; } } ImGui::EndTable(); }
  ImGui::PopStyleVar(); ImGui::PopID(); }
static void block(const Node &n) {
  if (n.hidden()) return; float W = ImGui::GetContentRegionAvail().x;
  if (n.tag == "style" || n.tag == "script") return;
  if (n.tag == "h1" || n.tag == "h2") { semi(1.22f); ImGui::TextWrapped("%s", trim(txt(n)).c_str()); ImGui::PopFont(); return; }
  if (n.tag == "h3" || n.tag == "h4") { ImGui::Dummy(ImVec2(0, 5 * ui)); semi(); ImGui::PushStyleColor(ImGuiCol_Text, cAcc); ImGui::TextWrapped("%s", trim(txt(n)).c_str()); ImGui::PopStyleColor(); ImGui::PopFont(); ImGui::Separator(); return; }
  if (n.tag == "p" || (n.tag == "div" && n.has("note"))) { bool note = n.has("note"); ImVec4 c = cSub; bool h = colOf(n.col, c) || note; if (isWidget(n)) { flow(n); return; } if (h) ImGui::PushStyleColor(ImGuiCol_Text, c); ImGui::TextWrapped("%s", trim(txt(n)).c_str()); if (h) ImGui::PopStyleColor(); return; }
  if (n.tag == "label") { const Node *f = byTag(n, "input"); if (!f) f = byTag(n, "select"); if (!f) f = byTag(n, "textarea"); if (!f) { flow(n); return; } string l, u; for (auto &k : n.k) if (k.tag == "span" && !isWidget(k)) l = trim(txt(k)); if (auto e = byTag(n, "em")) u = trim(txt(*e)); float x = ImGui::GetCursorPosX(), uw = u.empty() ? 0 : std::max(38 * ui, ImGui::CalcTextSize(u.c_str()).x + 6 * ui), fw = f->tag == "input" && f->ex[0] == 't' && !u.empty() ? W * .44f - uw : W * .5f - uw; bool chk = f->ex.rfind("checkbox", 0) == 0; if (chk) fw = 24 * ui; ImGui::AlignTextToFramePadding(); ImGui::PushTextWrapPos(x + W - fw - uw - 8 * ui); ImGui::TextUnformatted(l.c_str()); ImGui::PopTextWrapPos(); ImGui::SameLine(x + W - fw - uw); widget(*f, fw); if (!u.empty()) { ImGui::SameLine(0, 6 * ui); ImGui::TextColored(cSub, "%s", u.c_str()); } return; }
  if (n.has("ro")) { string a, b; if (n.k.size()) a = trim(txt(n.k[0])); const Node *w = nullptr; for (size_t i = 1; i < n.k.size(); i++) { b += txt(n.k[i]); if (isWidget(n.k[i])) w = byTag(n.k[i], "button"); } b = trim(b); float x = ImGui::GetCursorPosX(); ImGui::AlignTextToFramePadding(); bool hl = n.has("hl"); ImVec4 c = n.has("w") ? cWarn : cInk; if (hl) semi(); float aw = ImGui::CalcTextSize(a.c_str()).x; semi(); float bw = ImGui::CalcTextSize(b.c_str()).x + 2 * ui + (w ? 16 * ui : 0); ImGui::PopFont(); bool two = aw + bw + 12 * ui > W; ImGui::PushStyleColor(ImGuiCol_Text, hl ? cInk : cSub); ImGui::TextWrapped("%s", a.c_str()); ImGui::PopStyleColor(); if (!hl) semi(); if (!two) ImGui::SameLine(x + W - bw); if (w) widget(*w, 0); else { ImGui::PushStyleColor(ImGuiCol_Text, c); if (two) ImGui::Indent(10 * ui); ImGui::TextWrapped("%s", b.c_str()); if (two) ImGui::Unindent(10 * ui); ImGui::PopStyleColor(); } ImGui::PopFont(); return; }
  if (n.has("btnrow") || n.has("add") || n.has("hd") || n.has("lyh") || n.has("lyg") || n.has("ol") || n.has("row") || n.has("foot")) { float x0 = ImGui::GetCursorScreenPos().x, xm = x0 + W; bool first = true; auto it = [&](const Node &k) { float w = 0; if (k.tag == "button") { w = ImGui::CalcTextSize(trim(txt(k)).c_str()).x + ImGui::GetStyle().FramePadding.x * 2; } if (!first && ImGui::GetItemRectMax().x + 6 * ui + w < xm) ImGui::SameLine(0, 6 * ui); first = false; if (k.tag == "button" || k.tag == "select") widget(k, k.has("btn") || k.tag == "select" ? 0 : 0); else if (k.tag == "input") widget(k, W * .7f); else { string t = trim(txt(k)); if (t.empty()) return; ImGui::AlignTextToFramePadding(); semi(); ImGui::TextUnformatted(t.c_str()); ImGui::PopFont(); if (k.tag == "b" && ImGui::IsItemClicked()) click(k.uid); } };
    if (n.has("lyg")) { const Node &b = n.k[0]; ImVec4 c = cSub; if (auto i = byTag(b, "i")) colOf(i->col, c); bool on = b.has("on"); ImGui::PushID(b.uid); ImGui::PushStyleColor(ImGuiCol_CheckMark, c); ImGui::PushStyleVar(ImGuiStyleVar_FramePadding, ImVec2(3 * ui, 2 * ui)); if (ImGui::Checkbox(trim(txt(b)).c_str(), &on)) click(b.uid); ImGui::PopStyleVar(); ImGui::PopStyleColor(); ImGui::PopID(); if (n.k.size() > 1) { ImGui::SameLine(x0 - ImGui::GetWindowPos().x + W - 20 * ui); ImGui::PushID(n.k[1].uid); bool op = trim(txt(n.k[1])) == "▾"; if (ImGui::ArrowButton("##x", op ? ImGuiDir_Down : ImGuiDir_Right)) click(n.k[1].uid); ImGui::PopID(); } return; }
    for (auto &k : n.k) { if (k.hidden()) continue; if (k.tag == "span" && isWidget(k)) for (auto &q : k.k) it(q); else it(k); } return; }
  if (n.has("lys")) { bool on = n.has("on"); ImGui::PushID(n.uid); ImGui::Indent(14 * ui); ImGui::PushStyleVar(ImGuiStyleVar_FramePadding, ImVec2(2 * ui, 1 * ui)); if (ImGui::Checkbox(trim(txt(n)).c_str(), &on)) click(n.uid); ImGui::PopStyleVar(); ImGui::Unindent(14 * ui); ImGui::PopID(); return; }
  if (n.has("kpis")) { if (ImGui::BeginTable("kpi", (int)n.k.size(), ImGuiTableFlags_SizingStretchSame)) { ImGui::TableNextRow(); for (auto &k : n.k) { ImGui::TableNextColumn(); for (auto &q : k.k) { if (q.tag == "b") { semi(1.18f); ImGui::TextUnformatted(txt(q).c_str()); ImGui::PopFont(); } else ImGui::TextColored(cSub, "%s", txt(q).c_str()); } } ImGui::EndTable(); } return; }
  if (n.has("g") && n.tag == "div") { int c = std::max(1, (int)(W / (92 * ui))); int i = 0; float w = (W - (c - 1) * 4 * ui) / c; for (auto &b : n.k) { if (b.tag != "button") continue; if (i++ % c) ImGui::SameLine(0, 4 * ui); ImGui::PushID(b.uid); ImVec2 p = ImGui::GetCursorScreenPos(); if (b.has("on")) ImGui::PushStyleColor(ImGuiCol_Button, ImVec4(.75f, .92f, .96f, 1)); if (ImGui::Button("##g", ImVec2(w, 74 * ui))) click(b.uid); if (b.has("on")) ImGui::PopStyleColor(); if (auto s = byTag(b, "svg")) { auto vb = split(s->ex, '|'); float x, y, vw = 1, vh = 1; sscanf(vb[0].c_str(), "%f %f %f %f", &x, &y, &vw, &vh); float k = std::min(w * .7f / vw, 40 * ui / vh); ImGui::GetWindowDrawList()->AddImage(nodeImg(*s, vw * k, vh * k), ImVec2(p.x + (w - vw * k) / 2, p.y + 4 * ui + (40 * ui - vh * k) / 2), ImVec2(p.x + (w + vw * k) / 2, p.y + 4 * ui + (40 * ui + vh * k) / 2), ImVec2(0, 1), ImVec2(1, 0)); } string t; if (auto s = byTag(b, "span")) t = txt(*s); ImGui::GetWindowDrawList()->PushClipRect(p, ImVec2(p.x + w, p.y + 73 * ui), true); ImGui::GetWindowDrawList()->AddText(uiReg, ImGui::GetFontSize() * .78f, ImVec2(p.x + 4 * ui, p.y + 46 * ui), ImGui::GetColorU32(cInk), t.c_str(), nullptr, w - 6 * ui); ImGui::GetWindowDrawList()->PopClipRect(); if (ImGui::IsItemHovered(ImGuiHoveredFlags_DelayShort)) ImGui::SetTooltip("%s", t.c_str()); ImGui::PopID(); } return; }
  if (n.tag == "details") { string s; const Node *sm = nullptr; for (auto &k : n.k) if (k.tag == "summary") { sm = &k; s = trim(txt(k)); } ImGui::PushID(n.uid); if (n.fl & 16) ImGui::SetNextItemOpen(true, ImGuiCond_Appearing); if (ImGui::TreeNodeEx("##d", ImGuiTreeNodeFlags_SpanAvailWidth, "%s", s.c_str())) { for (auto &k : n.k) if (&k != sm) block(k); ImGui::TreePop(); } ImGui::PopID(); return; }
  if (n.tag == "ul" || n.tag == "ol") { int i = 1; for (auto &k : n.k) { if (k.tag != "li") continue; ImVec4 c = n.has("issues") ? (k.has("err") ? cErr : k.has("ok") ? cOk : cWarn) : cInk; ImGui::PushID(k.uid); ImGui::PushStyleColor(ImGuiCol_Text, c); if (n.tag == "ol") { ImGui::Text("%d.", i++); ImGui::SameLine(); } else { ImGui::Bullet(); ImGui::SameLine(); } ImGui::TextWrapped("%s", trim(txt(k)).c_str()); if ((k.fl & 8) && ImGui::IsItemHovered()) { ImGui::SetMouseCursor(ImGuiMouseCursor_Hand); if (ImGui::IsItemClicked()) click(k.uid); } ImGui::PopStyleColor(); ImGui::PopID(); } return; }
  if (n.tag == "hr") { ImGui::Separator(); return; } if (n.tag == "table") { table(n); return; }
  if (n.tag == "button" && n.has("msg")) { ImGui::PushStyleColor(ImGuiCol_Text, n.has("err") ? cErr : n.has("ok") ? cOk : cWarn); ImGui::PushID(n.uid); ImGui::TextWrapped("%s", trim(txt(n)).c_str()); if (ImGui::IsItemClicked()) click(n.uid); ImGui::PopID(); ImGui::PopStyleColor(); return; }
  if (n.tag == "button" || n.tag == "select" || n.tag == "input" || n.tag == "textarea" || n.tag == "svg" || n.tag == "canvas") { widget(n, n.tag == "button" ? (byTag(n, "svg") ? W - 12 * ui : 0) : W); return; }
  flow(n);
}

// ---------------------------------------------------------------- main window
static Img cvImg, gloImg, svgImg; static float sideW = 372; static bool split2 = false; static float splitAt = .5f; static string wtitle;
static int L3() { return lang == "ru" ? 1 : lang == "en" ? 2 : 0; }
static const char *W3(const char *d, const char *r, const char *e) { return L3() == 1 ? r : L3() == 2 ? e : d; }
static void rect(const char *id, float x, float y, float w, float h) { string k = id; later.push_back([=] { run("__rect", {js(k), N(x), N(y), N(w), N(h)}); }); }
static ImTextureID icon(const string &sel, const Node &b, bool white) { const Node *s = byTag(b, "svg"); if (!s) return 0; (void)sel; (void)white; return nodeImg(*s, 24, 24); }
// one drawing area: image + mouse input for the script side
static void area(const char *id, ImTextureID tex, ImTextureID over, ImVec2 p, ImVec2 s) {
  ImGui::SetCursorScreenPos(p); ImDrawList *d = ImGui::GetWindowDrawList(); d->AddRectFilled(p, ImVec2(p.x + s.x, p.y + s.y), IM_COL32(251, 251, 248, 255)); if (tex) d->AddImage(tex, p, ImVec2(p.x + s.x, p.y + s.y), ImVec2(0, 1), ImVec2(1, 0)); if (over) d->AddImage(over, p, ImVec2(p.x + s.x, p.y + s.y), ImVec2(0, 1), ImVec2(1, 0));
  ImGui::PushID(id); ImGui::SetNextItemAllowOverlap(); ImGui::InvisibleButton("a", s, ImGuiButtonFlags_MouseButtonLeft | ImGuiButtonFlags_MouseButtonRight | ImGuiButtonFlags_MouseButtonMiddle); bool hov = ImGui::IsItemHovered(), act = ImGui::IsItemActive(); ImGuiIO &io = ImGui::GetIO(); static std::map<string, int> dn; static std::map<string, ImVec2> lp; int &D = dn[id]; string k = id;
  auto ev = [&](const char *t, int b, float dy = 0) { string T = t; ImVec2 m = io.MousePos; bool sh = io.KeyShift, ct = io.KeyCtrl; later.push_back([=] { run("__ptr", {js(k), js(T), N(m.x), N(m.y), N(b), JS_NewBool(cx, sh), JS_NewBool(cx, ct), N(dy)}); }); };
  const int B[3] = {0, 2, 1}; for (int i = 0; i < 3; i++) if (hov && ImGui::IsMouseClicked(i) && !D) { D = i + 1; ev("pointerdown", B[i]); ImGui::SetWindowFocus(); }
  ImVec2 &l = lp[id]; if ((hov || act || D) && (l.x != io.MousePos.x || l.y != io.MousePos.y)) { l = io.MousePos; ev("pointermove", D ? B[D - 1] : 0); }
  if (D && !ImGui::IsMouseDown(D - 1)) { ev("pointerup", B[D - 1]); D = 0; } if (hov && ImGui::IsMouseDoubleClicked(0)) ev("dblclick", 0); if (hov && io.MouseWheel != 0) ev("wheel", 0, -io.MouseWheel * 100); static std::map<string, bool> was; if (was[id] && !hov && !D) ev("pointerleave", 0); was[id] = hov; ImGui::PopID();
}
static bool overlay(const char *name, ImVec2 pos, ImVec2 piv, float w = 0, float maxH = 0) { ImGui::SetNextWindowPos(pos, ImGuiCond_Always, piv); if (w > 0) ImGui::SetNextWindowSizeConstraints(ImVec2(w, 0), ImVec2(w, maxH > 0 ? maxH : 9999)); return ImGui::Begin(name, nullptr, ImGuiWindowFlags_NoDecoration * 0 | ImGuiWindowFlags_NoTitleBar | ImGuiWindowFlags_NoResize | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_AlwaysAutoResize | ImGuiWindowFlags_NoSavedSettings | ImGuiWindowFlags_NoFocusOnAppearing | ImGuiWindowFlags_NoDocking); }
static void rowOf(const Node &n) { bool f = true; for (auto &k : n.k) { if (k.hidden() || k.tag.empty()) continue; if (k.tag == "div" || k.tag == "label") { if (k.tag == "label") { string l; for (auto &q : k.k) if (q.tag == "span") l = trim(txt(q)); const Node *w = byTag(k, "input"); if (!w) w = byTag(k, "select"); if (!f) ImGui::SameLine(); f = false; ImGui::AlignTextToFramePadding(); ImGui::TextUnformatted(l.c_str()); ImGui::SameLine(0, 5 * ui); if (w) widget(*w, (w->tag == "select" ? 170 : 76) * ui); } continue; } if (!f) ImGui::SameLine(); f = false; if (k.has("sp")) { ImGui::Dummy(ImVec2(14 * ui, 1)); continue; } if (k.tag == "span") { ImGui::AlignTextToFramePadding(); ImGui::TextUnformatted(trim(txt(k)).c_str()); } else if (k.tag == "button") { if (trim(txt(k)) == "🗑") { ImGui::PushID(k.uid); if (k.off()) ImGui::BeginDisabled(); if (ImGui::Button(W3("Löschen", "Удалить", "Delete"))) click(k.uid); if (k.off()) ImGui::EndDisabled(); ImGui::PopID(); } else widget(k, 0); } else widget(k, (k.tag == "input" ? 260 : 170) * ui); } }
static void menuBtn(const Node *n, const char *key = nullptr, const char *label = nullptr) { if (!n || n->hidden()) return; string t = label ? label : trim(txt(*n)), sm; if (auto s = byTag(*n, "small")) { sm = txt(*s); if (!label && t.size() >= sm.size()) t = trim(t.substr(0, t.size() - sm.size())); } if (t.empty() || !byTag(*n, "span") || n->has("tool")) t = label ? label : !n->title.empty() ? n->title : t; ImGui::PushID(n->uid); if (ImGui::MenuItem(t.c_str(), key ? key : sm.c_str(), n->has("on"), !n->off())) click(n->uid); ImGui::PopID(); }
static bool allHidden(const Node &n) { return n.k.empty(); }

static void frameUi() {
  Node &top = tree["top"], &tools = tree["tools"], &fm = tree["fileMenu"], &st = tree["status"], &vs = tree["viewSw"]; if (auto l = find(top, "lang")) lang = l->text; typing = false; ImVec2 D = ImGui::GetIO().DisplaySize;
  if (ImGui::BeginMainMenuBar()) {
    if (ImGui::BeginMenu(W3("Datei", "Файл", "File"))) { for (auto &k : fm.k) { if (k.tag == "hr") ImGui::Separator(); else if (k.tag == "button") { if (k.act == "print") continue; menuBtn(&k); if (k.act == "save" && ImGui::MenuItem(W3("Speichern unter…", "Сохранить как…", "Save as…"), "Ctrl+Shift+S")) later.push_back([] { run("__doSaveAs"); }); } } ImGui::Separator(); if (ImGui::MenuItem(W3("Beenden", "Выход", "Exit"), "Alt+F4")) wantQuit = true; ImGui::EndMenu(); }
    if (ImGui::BeginMenu(W3("Bearbeiten", "Правка", "Edit"))) { menuBtn(find(top, "undoBtn"), "Ctrl+Z"); menuBtn(find(top, "redoBtn"), "Ctrl+Y"); ImGui::Separator(); menuBtn(find(tools, "delBtn"), "Entf / Del"); ImGui::EndMenu(); }
    if (ImGui::BeginMenu(W3("Ansicht", "Вид", "View"))) { for (auto &k : vs.k) if (k.tag == "button") menuBtn(&k); ImGui::Separator(); for (auto &k : tree["v3tools"].k) if (k.tag == "button") menuBtn(&k); ImGui::Separator(); menuBtn(find(tools, "fitBtn"), "F"); menuBtn(find(st, "labelSt")); ImGui::EndMenu(); }
    if (ImGui::BeginMenu(W3("Werkzeuge", "Инструменты", "Tools"))) { for (auto &k : tools.k) if (k.has("tool") && k.id.empty()) menuBtn(&k); ImGui::Separator(); menuBtn(find(st, "orthoSt"), "O"); ImGui::EndMenu(); }
    if (ImGui::BeginMenu(W3("Sprache", "Язык", "Language"))) { if (auto l = find(top, "lang")) { const char *n[3] = {"Deutsch", "Русский", "English"}, *c[3] = {"de", "ru", "en"}; for (int i = 0; i < 3; i++) if (ImGui::MenuItem(n[i], nullptr, lang == c[i])) change(l->uid, c[i], false); } ImGui::EndMenu(); }
    if (auto h = find(top, "helpBtn")) if (ImGui::MenuItem(h->title.c_str())) click(h->uid);
    ImGui::EndMainMenuBar();
  }
  float y0 = ImGui::GetFrameHeight(), hs = 34 * ui, tw = 50 * ui, sw = sideW * ui; const ImGuiWindowFlags F = ImGuiWindowFlags_NoTitleBar | ImGuiWindowFlags_NoResize | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoSavedSettings | ImGuiWindowFlags_NoBringToFrontOnFocus | ImGuiWindowFlags_NoDocking; string cls = tree["stage"].cls; bool scheme = tree["stage"].has("vscheme"), station = tree["stage"].has("vstation"), full = scheme || station;
  if (full) sw = 0;
  auto W = [&](const char *n, float x, float y, float w, float h, ImVec2 pad) { ImGui::SetNextWindowPos(ImVec2(x, y)); ImGui::SetNextWindowSize(ImVec2(w, h)); ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, pad); ImGui::PushStyleVar(ImGuiStyleVar_WindowRounding, 0); ImGui::Begin(n, nullptr, F); ImGui::PopStyleVar(2); };
  // tools
  W("##tools", 0, y0, tw, D.y - y0 - hs, ImVec2(5 * ui, 6 * ui)); for (auto &k : tools.k) { if (k.tag == "hr") { ImGui::Separator(); continue; } if (k.tag != "button" || k.id == "sheetBtn") continue; ImGui::PushID(k.uid); ImVec2 p = ImGui::GetCursorScreenPos(); float s = 40 * ui; bool on = k.has("on"); ImGui::PushStyleColor(ImGuiCol_Button, on ? ImVec4(.68f, .9f, .95f, 1) : ImVec4(0, 0, 0, 0)); if (ImGui::Button("##t", ImVec2(s, 36 * ui))) click(k.uid); ImGui::PopStyleColor(); tip(k); ImGui::GetWindowDrawList()->AddImage(icon("", k, on), ImVec2(p.x + 8 * ui, p.y + 6 * ui), ImVec2(p.x + 32 * ui, p.y + 30 * ui), ImVec2(0, 1), ImVec2(1, 0)); ImGui::PopID(); } ImGui::End();
  // status bar
  W("##status", 0, D.y - hs, D.x, hs, ImVec2(10 * ui, 4 * ui)); { ImGui::AlignTextToFramePadding(); string c = find(st, "coords") ? txt(*find(st, "coords")) : ""; ImGui::TextUnformatted(c.c_str()); ImGui::SameLine(190 * ui); bool f = true; for (auto &k : st.k) { if (k.id == "coords" || k.id == "calcSt" || k.has("sp") || k.tag.empty()) continue; if (!f) ImGui::SameLine(0, 9 * ui); f = false; if (k.tag == "span") { ImGui::AlignTextToFramePadding(); ImGui::TextColored(cSub, "%s", txt(k).c_str()); } else widget(k, k.tag == "select" ? 112 * ui : 0); } string cs = wk.st == 1 ? W3("Trassen werden berechnet…", "Расчёт трасс…", "Routing…") : find(st, "calcSt") ? txt(*find(st, "calcSt")) : ""; if (!dataOk) cs = W3("Datenordner schreibgeschützt!", "Папка данных защищена от записи!", "Data folder is read-only!"); float w = ImGui::CalcTextSize(cs.c_str()).x; ImGui::SameLine(D.x - w - 14 * ui); ImGui::AlignTextToFramePadding(); ImGui::TextColored(wk.st == 1 ? cAcc : dataOk ? cSub : cErr, "%s", cs.c_str()); } ImGui::End();
  // right panel
  if (!full) { W("##side", D.x - sw, y0, sw, D.y - y0 - hs, ImVec2(0, 0)); ImVec2 p = ImGui::GetCursorScreenPos(); ImGui::InvisibleButton("##sp", ImVec2(5 * ui, D.y - y0 - hs)); if (ImGui::IsItemHovered() || ImGui::IsItemActive()) ImGui::SetMouseCursor(ImGuiMouseCursor_ResizeEW); if (ImGui::IsItemActive()) sideW = std::min(760.f, std::max(300.f, sideW - ImGui::GetIO().MouseDelta.x / ui)); ImGui::SetCursorScreenPos(ImVec2(p.x + 5 * ui, p.y)); ImGui::BeginChild("##in", ImVec2(0, 0), ImGuiChildFlags_AlwaysUseWindowPadding); block(tree["summary"]); ImGui::Dummy(ImVec2(0, 2)); if (ImGui::BeginTabBar("tabs", ImGuiTabBarFlags_FittingPolicyScroll)) { static string cur; for (auto &k : tree["side"].k) if (k.has("tabs")) for (auto &b : k.k) if (b.tag == "button") { bool on = b.has("on"); ImGuiTabItemFlags tf = on && cur != b.id + std::to_string(b.uid) ? ImGuiTabItemFlags_SetSelected : 0; if (ImGui::BeginTabItem((txt(b) + "###t" + std::to_string(b.uid)).c_str(), nullptr, tf)) ImGui::EndTabItem(); if (ImGui::IsItemClicked() && !on) click(b.uid); if (on) cur = b.id + std::to_string(b.uid); } ImGui::EndTabBar(); }
    ImGui::BeginChild("##pane", ImVec2(0, 0)); static string lastKey; auto &pn = tree["pane"]; string key; for (auto &k : pn.k) if (k.tag == "h2") { key = txt(k); break; } if (key != lastKey) { ImGui::SetScrollY(0); lastKey = key; } flow(pn); ImGui::Dummy(ImVec2(0, 20 * ui)); ImGui::EndChild(); ImGui::EndChild(); ImGui::End(); }
  // drawing area
  ImVec2 A(tw, y0), S(D.x - tw - sw, D.y - y0 - hs); W("##stage", A.x, A.y, S.x, S.y, ImVec2(0, 0));
  if (!full) { rect("stage", A.x, A.y, S.x, S.y); bool v3 = tree["stage"].has("v3d"), sp = tree["stage"].has("vsplit"); float wl = v3 ? 0 : sp ? floorf(S.x * splitAt) : S.x; if (!v3) rect("cv", A.x, A.y, wl, S.y); if (v3 || sp) { float g = sp ? 5 * ui : 0; rect("gl", A.x + wl + g, A.y, S.x - wl - g, S.y); area("gl", (ImTextureID)(intptr_t)g3.fbo.tex, (ImTextureID)(intptr_t)gloImg.f.tex, ImVec2(A.x + wl + g, A.y), ImVec2(S.x - wl - g, S.y)); if (sp) { ImGui::SetCursorScreenPos(ImVec2(A.x + wl, A.y)); ImGui::InvisibleButton("##sv", ImVec2(g, S.y)); if (ImGui::IsItemHovered() || ImGui::IsItemActive()) ImGui::SetMouseCursor(ImGuiMouseCursor_ResizeEW); if (ImGui::IsItemActive()) splitAt = std::min(.85f, std::max(.15f, splitAt + ImGui::GetIO().MouseDelta.x / S.x)); } } if (!v3) area("cv", (ImTextureID)(intptr_t)cvImg.f.tex, 0, A, ImVec2(wl, S.y)); }
  else { Node &bar = tree[scheme ? "scbar" : "stbar"]; ImGui::SetCursorPos(ImVec2(10 * ui, 8 * ui)); ImGui::BeginChild("##bar", ImVec2(S.x - 20 * ui, 34 * ui)); rowOf(bar); ImGui::EndChild(); float by = A.y + 46 * ui, bh = S.y - 46 * ui, lw = scheme ? 214 * ui : 0, rw = scheme ? (tree["scinfo"].k.empty() ? 0 : 290 * ui) : 430 * ui; if (scheme) { ImGui::SetCursorScreenPos(ImVec2(A.x, by)); ImGui::BeginChild("##pal", ImVec2(lw, bh), ImGuiChildFlags_AlwaysUseWindowPadding); block(tree["scpal"]); ImGui::EndChild(); }
    const char *id = scheme ? "scsvg" : "stsvg"; ImVec2 q(A.x + lw, by), z(S.x - lw - rw, bh); rect(id, q.x, q.y, z.x, z.y); JSValue v = call("__svgVer", {js(id)}); string ver = string(id) + std::to_string((int)jnum(cx, v)) + "/" + std::to_string((int)z.x) + "x" + std::to_string((int)z.y); JS_FreeValue(cx, v); if (svgImg.key != ver) { JSValue r = call("__svgById", {js(id), N(z.x), N(z.y)}); if (JS_IsArray(r)) { JSValue a = JS_GetPropertyUint32(cx, r, 0), b = JS_GetPropertyUint32(cx, r, 1); paintTo(svgImg.f, toBuf(a), toStrs(b), z.x, z.y, 1); JS_FreeValue(cx, a); JS_FreeValue(cx, b); } JS_FreeValue(cx, r); svgImg.key = ver; }
    area(id, (ImTextureID)(intptr_t)svgImg.f.tex, 0, q, z); string em = trim(txt(tree[scheme ? "scempty" : "stempty"])), hi = scheme ? trim(txt(tree["schint"])) : ""; if (!em.empty()) { ImGui::SetCursorScreenPos(ImVec2(q.x + 40 * ui, q.y + 40 * ui)); ImGui::PushTextWrapPos(q.x - A.x + z.x - 40 * ui); ImGui::TextColored(cSub, "%s", em.c_str()); ImGui::PopTextWrapPos(); } if (!hi.empty()) { ImGui::SetCursorScreenPos(ImVec2(q.x + 10 * ui, q.y + z.y - 24 * ui)); ImGui::TextColored(cSub, "%s", hi.c_str()); }
    if (rw > 0) { ImGui::SetCursorScreenPos(ImVec2(q.x + z.x, by)); ImGui::BeginChild("##inf", ImVec2(rw, bh), ImGuiChildFlags_AlwaysUseWindowPadding); flow(tree[scheme ? "scinfo" : "stside"]); ImGui::EndChild(); } }
  ImGui::End();
  // controls floating over the drawing
  float ov = A.x + S.x - 10 * ui; ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, ImVec2(6 * ui, 5 * ui));
  if (overlay("##vs", ImVec2(ov, A.y + (full ? 6 : 10) * ui), ImVec2(1, 0))) rowOf(vs); ImGui::End();
  if (!full) { if (overlay("##left", ImVec2(A.x + 10 * ui, A.y + 10 * ui), ImVec2(0, 0), 226 * ui, S.y - 20 * ui)) { for (auto &k : tree["floorSw"].k) if (k.tag == "button") widget(k, ImGui::GetContentRegionAvail().x); flow(tree["sysSw"]); } ImGui::End();
    if (tree["stage"].has("v3d") || tree["stage"].has("vsplit")) { if (overlay("##v3", ImVec2(ov, A.y + 54 * ui), ImVec2(1, 0))) rowOf(tree["v3tools"]); ImGui::End(); }
    if (!tree["drawbar"].hidden() && !allHidden(tree["drawbar"])) { bool pipe = tree["drawbar"].has("pipe") || !tree["drawbar"].has("fx"); Node n = tree["drawbar"]; for (auto &k : n.k) if ((k.has("pipeOnly") && !pipe) || (k.has("fxOnly") && pipe)) k.fl |= 1; if (overlay("##db", ImVec2(A.x + S.x / 2, A.y + S.y - 12 * ui), ImVec2(.5f, 1))) rowOf(n); ImGui::End(); }
    if (!tree["simbar"].hidden()) { if (overlay("##sb", ImVec2(A.x + S.x / 2, A.y + S.y - 12 * ui), ImVec2(.5f, 1))) rowOf(tree["simbar"]); ImGui::End(); }
    if (!tree["legend"].hidden() && !trim(txt(tree["legend"])).empty()) { if (overlay("##lg", ImVec2(A.x + 200 * ui, A.y + S.y - 60 * ui), ImVec2(0, 1))) { bool f = true; for (auto &k : tree["legend"].k) { if (!f) ImGui::SameLine(); f = false; if (auto i = byTag(k, "i")) { ImVec4 c; if (colOf(i->col, c)) { ImGui::ColorButton(("##c" + std::to_string(i->uid)).c_str(), c, ImGuiColorEditFlags_NoTooltip | ImGuiColorEditFlags_NoBorder, ImVec2(12 * ui, 12 * ui)); ImGui::SameLine(0, 4 * ui); } } ImGui::TextUnformatted(trim(txt(k)).c_str()); } } ImGui::End(); }
    if (!tree["empty"].hidden()) { if (overlay("##em", ImVec2(A.x + S.x / 2, A.y + S.y / 2), ImVec2(.5f, .5f), 380 * ui)) flow(tree["empty"]); ImGui::End(); } }
  if (tree["toast"].has("show")) { ImGui::PushStyleColor(ImGuiCol_WindowBg, ImVec4(.09f, .1f, .12f, .95f)); ImGui::PushStyleColor(ImGuiCol_Text, ImVec4(1, 1, 1, 1)); ImGui::SetNextWindowBgAlpha(.94f); if (overlay("##toast", ImVec2(A.x + S.x / 2, A.y + S.y - 64 * ui), ImVec2(.5f, 1))) ImGui::TextUnformatted(txt(tree["toast"]).c_str()); ImGui::BringWindowToDisplayFront(ImGui::GetCurrentWindow()); ImGui::End(); ImGui::PopStyleColor(2); }
  ImGui::PopStyleVar();
  // dialogs
  auto &md = tree["modal"]; static bool was = false; bool open = !md.hidden() && !md.k.empty(); if (open && !was) ImGui::OpenPopup("###modal"); was = open; ImGui::SetNextWindowPos(ImVec2(D.x / 2, D.y / 2), ImGuiCond_Always, ImVec2(.5f, .5f)); ImGui::SetNextWindowSizeConstraints(ImVec2(620 * ui, 0), ImVec2(820 * ui, D.y * .86f)); string mt = find(md, "mTitle") ? txt(*find(md, "mTitle")) : ""; bool keep = true;
  if (ImGui::BeginPopupModal((mt + "###modal").c_str(), &keep, ImGuiWindowFlags_AlwaysAutoResize | ImGuiWindowFlags_NoSavedSettings)) { if (!open) ImGui::CloseCurrentPopup(); else { if (auto b = find(md, "mBody")) flow(*b); ImGui::Dummy(ImVec2(0, 6 * ui)); ImGui::Separator(); if (auto f = find(md, "mFoot")) { bool fi = true; for (auto &k : f->k) { if (!fi) ImGui::SameLine(); fi = false; widget(k, 0); } } } ImGui::EndPopup(); } if (!keep && open) clickSel("#mClose");
}

static const char *ROOTS[] = {"top", "tools", "stage", "viewSw", "floorSw", "sysSw", "v3tools", "simbar", "drawbar", "empty", "legend", "toast", "side", "summary", "pane", "status", "fileMenu", "modal", "scbar", "scpal", "scinfo", "schint", "scempty", "stbar", "stside", "stempty"};
static void syncTree() { JSValue ids = JS_NewArray(cx); for (int i = 0; i < (int)IM_ARRAYSIZE(ROOTS); i++) JS_SetPropertyUint32(cx, ids, i, js(ROOTS[i])); JSValue r = call("__sync", {ids}); if (JS_IsObject(r)) for (auto id : ROOTS) { JSValue v = JS_GetPropertyStr(cx, r, id); if (JS_IsString(v)) { string s = jstr(cx, v); auto R = split(s, '\x1e'); size_t i = 0; tree[id] = parseNode(R, i); } JS_FreeValue(cx, v); } JS_FreeValue(cx, r); }
static void syncCanvas() { JSValue r = call("__canvases"); JSValue l = JS_GetPropertyStr(cx, r, "length"); int n = (int)jnum(cx, l); JS_FreeValue(cx, l); for (int i = 0; i + 4 < n; i += 5) { JSValue v[5]; for (int j = 0; j < 5; j++) v[j] = JS_GetPropertyUint32(cx, r, i + j); string id = jstr(cx, v[0]); float w = (float)jnum(cx, v[3]), h = (float)jnum(cx, v[4]); if (w > 1 && h > 1) paintTo((id == "cv" ? cvImg : gloImg).f, toBuf(v[1]), toStrs(v[2]), w, h, 1); for (auto &x : v) JS_FreeValue(cx, x); } JS_FreeValue(cx, r); }
static const char *keyName(int k) { switch (k) { case GLFW_KEY_ENTER: case GLFW_KEY_KP_ENTER: return "Enter"; case GLFW_KEY_ESCAPE: return "Escape"; case GLFW_KEY_DELETE: return "Delete"; case GLFW_KEY_BACKSPACE: return "Backspace"; case GLFW_KEY_LEFT_SHIFT: case GLFW_KEY_RIGHT_SHIFT: return "Shift"; } static char b[2]; if (k >= 'A' && k <= 'Z') { b[0] = (char)(k + 32); return b; } if (k >= '0' && k <= '9') { b[0] = (char)k; return b; } if (k >= GLFW_KEY_KP_0 && k <= GLFW_KEY_KP_9) { b[0] = (char)('0' + k - GLFW_KEY_KP_0); return b; } return nullptr; }
static void onKey(GLFWwindow *, int k, int, int a, int m) { if (typing || ImGui::GetIO().WantTextInput) return; const char *n = keyName(k); if (!n) return; if (a == GLFW_PRESS && k == GLFW_KEY_S && (m & GLFW_MOD_CONTROL) && (m & GLFW_MOD_SHIFT)) { run("__doSaveAs"); return; } if (a == GLFW_REPEAT && k != GLFW_KEY_Z && k != GLFW_KEY_Y) return; run("__key", {js(a == GLFW_RELEASE ? "keyup" : "keydown"), js(n), JS_NewBool(cx, m & GLFW_MOD_CONTROL), JS_NewBool(cx, m & GLFW_MOD_SHIFT)}); }
static void openPath(const string &p) { string d; if (readFile(pth(p), d)) run("__drop_", {js(u8(pth(p).filename())), js(p), JS_NewArrayBufferCopy(cx, (const uint8_t *)d.data(), d.size())}); }
static void onDrop(GLFWwindow *, int n, const char **p) { if (n > 0) openPath(p[0]); }
static void jobs() { JSContext *c; int r; while ((r = JS_ExecutePendingJob(rt, &c)) != 0) if (r < 0) jsErr(c); }
static void style() { ImGuiStyle &s = ImGui::GetStyle(); s = ImGuiStyle(); ImGui::StyleColorsLight(); s.FontSizeBase = 15; s.WindowRounding = 7; s.FrameRounding = 5; s.PopupRounding = 6; s.GrabRounding = 5; s.TabRounding = 5; s.ScrollbarSize = 13; s.FramePadding = ImVec2(8, 4); s.ItemSpacing = ImVec2(7, 5); s.WindowPadding = ImVec2(10, 8); s.FrameBorderSize = 1; ImVec4 *c = s.Colors; c[ImGuiCol_Text] = cInk; c[ImGuiCol_WindowBg] = ImVec4(1, 1, 1, 1); c[ImGuiCol_ChildBg] = ImVec4(1, 1, 1, 1); c[ImGuiCol_MenuBarBg] = ImVec4(.95f, .955f, .96f, 1); c[ImGuiCol_Border] = cLine; c[ImGuiCol_FrameBg] = ImVec4(.975f, .977f, .98f, 1); c[ImGuiCol_FrameBgHovered] = ImVec4(.92f, .96f, .975f, 1); c[ImGuiCol_FrameBgActive] = ImVec4(.87f, .945f, .965f, 1); c[ImGuiCol_Button] = ImVec4(.955f, .96f, .965f, 1); c[ImGuiCol_ButtonHovered] = ImVec4(.87f, .945f, .965f, 1); c[ImGuiCol_ButtonActive] = ImVec4(.72f, .9f, .94f, 1); c[ImGuiCol_Header] = ImVec4(.84f, .94f, .965f, 1); c[ImGuiCol_HeaderHovered] = ImVec4(.88f, .955f, .97f, 1); c[ImGuiCol_HeaderActive] = ImVec4(.75f, .91f, .95f, 1); c[ImGuiCol_CheckMark] = cAcc; c[ImGuiCol_SliderGrab] = cAcc; c[ImGuiCol_SliderGrabActive] = cAcc; c[ImGuiCol_Tab] = ImVec4(1, 1, 1, 1); c[ImGuiCol_TabHovered] = ImVec4(.87f, .945f, .965f, 1); c[ImGuiCol_TabSelected] = ImVec4(.84f, .94f, .965f, 1); c[ImGuiCol_TabSelectedOverline] = cAcc; c[ImGuiCol_TitleBgActive] = ImVec4(.84f, .94f, .965f, 1); c[ImGuiCol_TitleBg] = c[ImGuiCol_TitleBgActive]; c[ImGuiCol_ModalWindowDimBg] = ImVec4(.1f, .11f, .13f, .45f); c[ImGuiCol_Separator] = cLine; s.ScaleAllSizes(ui); s.FontScaleDpi = ui; }

static int appMain(int argc, char **argv) {
  string openArg, evalArg; double until = 0; vector<string> steps; int ww = 1500, wh = 920; for (int i = 1; i < argc; i++) { string s = argv[i]; if (s == "--shot" && i + 1 < argc) { shotPath = argv[++i]; testMode = true; } else if (s == "--js" && i + 1 < argc) steps.push_back(argv[++i]); else if (s == "--size" && i + 1 < argc) sscanf(argv[++i], "%dx%d", &ww, &wh); else if (s[0] != '-') openArg = s; } (void)until;
#ifdef _WIN32
  wchar_t ep[4096]; GetModuleFileNameW(nullptr, ep, 4096); fs::path exe = fs::path(ep).parent_path(); { wchar_t l[16] = {}; GetUserDefaultLocaleName(l, 16); if (l[0] == 'r' && l[1] == 'u') lang = "ru"; else if (l[0] == 'e' && l[1] == 'n') lang = "en"; }
#else
  char ep[4096]; ssize_t en = readlink("/proc/self/exe", ep, 4095); fs::path exe = fs::path(string(ep, en > 0 ? en : 0)).parent_path(); if (getenv("OTGA_LANG")) lang = getenv("OTGA_LANG");
#endif
  dataDir = exe / "OpenTGA-Daten"; std::error_code ec; fs::create_directories(dataDir, ec); dataOk = writeFile(dataDir / "test.tmp", "x", 1); fs::remove(dataDir / "test.tmp", ec);
  glfwSetErrorCallback([](int, const char *m) { logMsg(string("window: ") + m); }); if (!glfwInit()) fatal("OpenTGA: GLFW"); glfwWindowHint(GLFW_CONTEXT_VERSION_MAJOR, 3); glfwWindowHint(GLFW_CONTEXT_VERSION_MINOR, 3); glfwWindowHint(GLFW_OPENGL_PROFILE, GLFW_OPENGL_CORE_PROFILE); glfwWindowHint(GLFW_OPENGL_FORWARD_COMPAT, 1); glfwWindowHint(GLFW_STENCIL_BITS, 8); glfwWindowHint(GLFW_VISIBLE, 0); if (!testMode) glfwWindowHint(GLFW_MAXIMIZED, 1);
  win = glfwCreateWindow(ww, wh, "OpenTGA", nullptr, nullptr); if (!win) fatal("OpenTGA: OpenGL 3.3\n\nDie Grafikkarte oder ihr Treiber unterstützt OpenGL 3.3 nicht. Bitte den Grafiktreiber installieren.\nВидеокарта или её драйвер не поддерживает OpenGL 3.3. Установите драйвер видеокарты.");
  glfwMakeContextCurrent(win); glfwSwapInterval(1); if (!gladLoadGL(glfwGetProcAddress)) fatal("OpenTGA: OpenGL"); { float sx, sy; glfwGetWindowContentScale(win, &sx, &sy); ui = std::min(3.f, std::max(1.f, sx)); }
  { int w, h, c; unsigned char *p = stbi_load_from_memory(png_icon, (int)png_icon_len, &w, &h, &c, 4); if (p) { GLFWimage im{w, h, p}; glfwSetWindowIcon(win, 1, &im); stbi_image_free(p); } }
  vg = nvgCreateGL3(NVG_ANTIALIAS | NVG_STENCIL_STROKES); fontReg = nvgCreateFontMem(vg, "r", (unsigned char *)font_reg, (int)font_reg_len, 0); fontSemi = nvgCreateFontMem(vg, "s", (unsigned char *)font_semi, (int)font_semi_len, 0); fontBold = nvgCreateFontMem(vg, "b", (unsigned char *)font_bold, (int)font_bold_len, 0); int fs2 = nvgCreateFontMem(vg, "x", (unsigned char *)font_sym, (int)font_sym_len, 0); for (int f : {fontReg, fontSemi, fontBold}) nvgAddFallbackFontId(vg, f, fs2);
  ImGui::CreateContext(); ImGuiIO &io = ImGui::GetIO(); io.IniFilename = nullptr; ImFontConfig fc; fc.FontDataOwnedByAtlas = false; ImFontConfig mc = fc; mc.MergeMode = true; uiReg = io.Fonts->AddFontFromMemoryTTF((void *)font_reg, (int)font_reg_len, 15, &fc); io.Fonts->AddFontFromMemoryTTF((void *)font_sym, (int)font_sym_len, 15, &mc); uiSemi = io.Fonts->AddFontFromMemoryTTF((void *)font_semi, (int)font_semi_len, 15, &fc); io.Fonts->AddFontFromMemoryTTF((void *)font_sym, (int)font_sym_len, 15, &mc); style();
  glfwSetKeyCallback(win, onKey); glfwSetDropCallback(win, onDrop); ImGui_ImplGlfw_InitForOpenGL(win, true); ImGui_ImplOpenGL3_Init("#version 330 core");
  initJs(); jobs(); if (!openArg.empty()) openPath(openArg); glfwShowWindow(win); if (testMode) logMsg("start " + std::to_string((int)nowMs()) + " ms"); size_t step = 0; int settle = 0; double nx = 0; int busy = 5;
  while (!wantQuit && !glfwWindowShouldClose(win)) {
    if (busy > 0 || testMode) { glfwPollEvents(); busy--; } else { double t0 = nowMs(); glfwWaitEventsTimeout(std::max(.004, std::min(.5, nx / 1000))); if (nowMs() - t0 < nx - 2) busy = 3; } frameNo++;
    int w, h; glfwGetFramebufferSize(win, &w, &h); if (w < 2 || h < 2) { nx = 200; continue; }
    if (wk.st == 2 && !typing && !ImGui::IsAnyItemActive()) { wk.th.join(); string o = std::move(wk.out); wk.st = 0; run("__routed", {js(o)}); jobs(); busy = 3; }
    { int ww2, hh2; glfwGetWindowSize(win, &ww2, &hh2); JS_SetPropertyStr(cx, G, "innerWidth", N(ww2)); JS_SetPropertyStr(cx, G, "innerHeight", N(hh2)); }
    g3.drew = false; double f0 = nowMs(); JSValue r = call("__frame"); nx = jnum(cx, r); JS_FreeValue(cx, r); jobs(); if (g3.drew) { glBindFramebuffer(GL_READ_FRAMEBUFFER, g3.fbo.msfb); glBindFramebuffer(GL_DRAW_FRAMEBUFFER, g3.fbo.fb); glBlitFramebuffer(0, 0, g3.fbo.w, g3.fbo.h, 0, 0, g3.fbo.w, g3.fbo.h, GL_COLOR_BUFFER_BIT, GL_NEAREST); glBindVertexArray(0); glDisable(GL_DEPTH_TEST); glBindFramebuffer(GL_FRAMEBUFFER, 0); }
    double f1 = nowMs(); syncCanvas(); syncTree(); double f2 = nowMs(); if (testMode && f2 - f0 > 60) logMsg("slow frame script " + std::to_string((int)(f1 - f0)) + " draw " + std::to_string((int)(f2 - f1)));
    r = call("__stageCls"); string sc = jstr(cx, r); JS_FreeValue(cx, r); size_t b = sc.find('|'); string tt = b == string::npos ? "OpenTGA" : sc.substr(b + 1); if (tt != wtitle) { wtitle = tt; glfwSetWindowTitle(win, tt.c_str()); }
    ImGui_ImplOpenGL3_NewFrame(); ImGui_ImplGlfw_NewFrame(); ImGui::NewFrame(); frameUi(); ImGui::Render(); glBindFramebuffer(GL_FRAMEBUFFER, 0); glViewport(0, 0, w, h); glClearColor(.93f, .92f, .9f, 1); glClear(GL_COLOR_BUFFER_BIT); ImGui_ImplOpenGL3_RenderDrawData(ImGui::GetDrawData());
    if (testMode && ++settle > 25 && !wk.st) { settle = 0; if (step < steps.size()) { string s = steps[step++]; if (s.rfind("shot:", 0) == 0) { FBO f; f.w = w; f.h = h; f.fb = 0; auto p = pngOf(f); writeFile(s.substr(5), (char *)p.data(), p.size()); } else { JSValue v = JS_Eval(cx, s.c_str(), s.size(), "step", JS_EVAL_TYPE_GLOBAL); if (JS_IsException(v)) jsErr(cx); else logMsg("> " + jstr(cx, v)); JS_FreeValue(cx, v); jobs(); } } else { FBO f; f.w = w; f.h = h; auto p = pngOf(f); writeFile(shotPath, (char *)p.data(), p.size()); break; } }
    glfwSwapBuffers(win); auto L = std::move(later); later.clear(); if (!L.empty()) { for (auto &f : L) f(); jobs(); } if (ImGui::GetIO().WantTextInput || ImGui::IsAnyMouseDown() || ImGui::GetIO().MouseDelta.x || ImGui::GetIO().MouseDelta.y || ImGui::GetIO().MouseWheel) busy = 4;
    if (frameNo % 200 == 0) for (auto it = imgs.begin(); it != imgs.end();) if (frameNo - it->second.seen > 200) { glDeleteFramebuffers(1, &it->second.f.fb); glDeleteTextures(1, &it->second.f.tex); glDeleteRenderbuffers(1, &it->second.f.rb); it = imgs.erase(it); } else ++it;
  }
  run("__flush"); if (wk.th.joinable()) wk.th.join(); glfwHideWindow(win); return 0;
}
#ifdef _WIN32
int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR, int) { int n; LPWSTR *w = CommandLineToArgvW(GetCommandLineW(), &n); vector<string> s; vector<char *> a; for (int i = 0; i < n; i++) s.push_back(u8(fs::path(w[i]))); for (auto &x : s) a.push_back(x.data()); int r = appMain(n, a.data()); ExitProcess(r); }
#else
int main(int c, char **v) { int r = appMain(c, v); fflush(stderr); _exit(r); }
#endif
