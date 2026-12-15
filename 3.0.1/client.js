
(function () {
  "use strict";

  /* ---------- 0. ATALK3 解析器 ---------- */
  var Lib = window.AtalkFormat || null;

  function stripIndent(block) {
    var lines = String(block || "").replace(/\r/g, "").split("\n");
    var min = 99;
    for (var i = 0; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      var m = lines[i].match(/^[ \t]*/);
      min = Math.min(min, m ? m[0].length : 0);
    }
    if (min === 99 || min === 0) return String(block || "").trim();
    return lines.map(function (l) { return l.slice(min); }).join("\n").trim();
  }

  function parseAtalk(text) {
    if (Lib) return Lib.parseAtalk(text);
    var posts = [];
    var src = String(text || "").replace(/^\uFEFF/, "");
    var hi = src.search(/^\/\/.*$/m);
    if (hi >= 0) src = src.slice(hi);
    var re = /^\[msg\s+code=([^\]]+)\][\s\S]*?^\[\/msg\]\s*$/gm, m;
    while ((m = re.exec(src))) {
      var blk = m[0];
      var p = { code: m[1].trim(), type: "normal", title: "",
                push: "#all", releaser: "anon", content: "", link: "" };
      var one = /^\[(type|title|push|releaser)\]\s*([\s\S]*?)\s*\[\/\1\]/gm, o;
      while ((o = one.exec(blk))) p[o[1]] = stripIndent(o[2]);
      var c = blk.match(/^\[content\]\s*([\s\S]*?)\s*\[\/content\]/m);
      if (c) p.content = stripIndent(c[1]);
      var l = blk.match(/^\[link\]\s*([^\]]*?)\s*\[\/link\]/m);
      if (l) p.link = l[1].trim();
      if (!p.type) p.type = "normal";
      posts.push(p);
    }
    return posts;
  }

  function toAtalk(posts) {
    if (Lib) return Lib.toAtalk(posts);
    var out = ["ATALK3", "version 3.0.1", "@time " + Date.now(),
               "@count " + posts.length, "//", ""];
    posts.forEach(function (p) {
      out.push("[msg code=" + (p.code || "") + "]");
      out.push("[type=" + (p.type || "normal") + "]");
      out.push("[title]" + (p.title || "") + "[/title]");
      out.push("[push]" + (p.push || "#all") + "[/push]");
      out.push("[releaser]" + (p.releaser || "anon") + "[/releaser]");
      out.push("[content]"); out.push(p.content || ""); out.push("[/content]");
      if (p.link) out.push("[link]" + p.link + "[/link]");
      out.push("[/msg]", "");
    });
    return out.join("\n");
  }

  /* ---------- 1. 加载器：后端 → data.json → localStorage ---------- */
  var API = "";                       // 同源部署；换域名只改这一行
  var LS_KEY = "atalk.posts.v1";
  var PEND_KEY = "atalk_pending";

  function fromApi() {
    return fetch(API + "/api/posts").then(function (r) {
      if (!r.ok) throw new Error("api " + r.status);
      return r.json();
    }).then(function (d) {
      return { source: "api", posts: (d && d.posts) || [] };
    });
  }

  function fromFile() {
    return fetch("./database/data.json", { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("file " + r.status);
      return r.text();
    }).then(function (t) {
      var posts = /^\s*ATALK3/m.test(t) ? parseAtalk(t) : (JSON.parse(t).posts || []);
      return { source: "file", posts: posts };
    });
  }

  function fromLocal() {
    var posts = [];
    try { posts = JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch (e) {}
    return Promise.resolve({ source: "local", posts: posts });
  }

  function loadPosts() {
    if (location.protocol === "file:") return fromLocal();
    return fromApi()["catch"](fromFile)["catch"](fromLocal);
  }

  function saveLocal(posts) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(posts.slice(0, 300))); } catch (e) {}
  }

  /* ---------- 2. 工具 ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function hash32(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function avatarColor(name) {
    var h = hash32(name || "anon");
    return "hsl(" + (h % 360) + "," + (55 + h % 30) + "%," + (38 + h % 18) + "%)";
  }
  function boardOf(p) {
    if (p.type === "bug") return "bug";
    if (p.type === "chat") return "chat";
    var s = (p.title || "") + (p.content || "");
    if (/bug|反馈|问题|建议/i.test(s)) return "bug";
    if (/voxel|方块|存档|区块/i.test(s)) return "VoxelCraft";
    return "chat";
  }
  function codeTime(code) {
    var m = /^(\d{12,14})_/.exec(String(code || ""));
    if (!m) return 0;
    var s = m[1];
    if (s.length === 12) s = "20" + s;
    return new Date(s.replace(/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/,
      "$1-$2-$3T$4:$5:$6")).getTime() || 0;
  }

  /* ---------- 3. 文案 ---------- */
  var I18N = {
    zh: { all: "全部", vx: "VoxelCraft", chat: "闲聊", bug: "反馈BUG",
          empty: "还没有帖子，点右上角「＋ 发帖」发第一条吧",
          api: "在线", file: "只读 · data.json", local: "本地模式",
          exp: "导出 .atalk", imp: "导入 .atalk",
          mail: "有建议？", mailT: "点这里发邮件", by: "发布于",
          newPost: "＋ 发帖" },
    en: { all: "All", vx: "VoxelCraft", chat: "Chat", bug: "Bugs",
          empty: "No posts yet — hit \"＋ New Post\" to start",
          api: "Online", file: "Read-only · data.json", local: "Local mode",
          exp: "Export .atalk", imp: "Import .atalk",
          mail: "Feedback?", mailT: "Send mail", by: "by",
          newPost: "＋ New Post" }
  };
  var lang = (navigator.language || "zh").indexOf("zh") === 0 ? "zh" : "en";

  var POST_T = {
    zh: { need: "昵称和标题不能为空", tooLong: "正文超过 2000 字",
          ok: "已发布", pending: "后端未连，已存本地待同步", fail: "发布失败，已存本地",
          nick: "昵称", title: "标题", body: "正文，支持多行",
          send: "发布", cancel: "取消", dlg: "发帖" },
    en: { need: "Nickname and title are required", tooLong: "Body exceeds 2000 chars",
          ok: "Posted", pending: "Offline, saved locally", fail: "Failed, saved locally",
          nick: "Nickname", title: "Title", body: "Body, multi-line",
          send: "Publish", cancel: "Cancel", dlg: "New Post" }
  };

  /* ---------- 4. 渲染 ---------- */
  var state = { posts: [], board: "all" };

  function $(id) { return document.getElementById(id); }

  function render() {
    var T = I18N[lang], list = $("list");
    var arr = state.posts.filter(function (p) {
      return state.board === "all" || boardOf(p) === state.board;
    }).sort(function (a, b) { return codeTime(b.code) - codeTime(a.code); });

    $("langBtn").textContent = lang === "zh" ? "EN" : "中文";
    $("btnNew").textContent = T.newPost;
    $("btnExport").textContent = T.exp;
    $("btnImport").textContent = T.imp;
    $("mailWrap").childNodes[0].nodeValue = T.mail + " ";
    $("mailLink").textContent = T.mailT;
    [["all", "all"], ["VoxelCraft", "vx"], ["chat", "chat"], ["bug", "bug"]].forEach(function (kv) {
      var el = document.querySelector('.board[data-b="' + kv[0] + '"]');
      if (el) el.textContent = T[kv[1]];
    });

    if (!arr.length) { list.innerHTML = '<p class="empty">' + esc(T.empty) + "</p>"; return; }
    list.innerHTML = arr.map(function (p) {
      var body = esc(p.content || "").replace(/\n{2,}/g, "</p><p>").replace(/\n/g, "<br />");
      var link = p.link
        ? '<p class="lk"><a href="' + esc(p.link) + '" target="_blank" rel="noopener">' +
          esc(p.link) + "</a></p>"
        : "";
      return '<article class="card">' +
        '<div class="hd">' +
          '<span class="av" style="background:' + avatarColor(p.releaser) + '">' +
            esc((p.releaser || "?").slice(0, 2)) + "</span>" +
          '<div><div class="tt">' + esc(p.title || "(无标题)") + "</div>" +
          '<div class="mt">' + esc(T.by) + " " + esc(p.releaser || "anon") + " · " +
            esc(String(p.code || "")) + "</div></div>" +
        "</div>" +
        '<div class="bd"><p>' + body + "</p>" + link + "</div>" +
        "</article>";
    }).join("");
  }

  /* ---------- 5. 轻提示 ---------- */
  function toast(msg) {
    var t = $("toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "toast";
      t.style.cssText = "position:fixed;left:50%;bottom:64px;transform:translateX(-50%);" +
        "background:#1b2436;border:1px solid #5ac8fa;color:#dfe7f5;" +
        "padding:7px 14px;z-index:99;max-width:90vw";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.display = "block";
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.style.display = "none"; }, 1800);
  }

  /* ---------- 6. 发帖弹窗 ---------- */
  var postSetLang = null;

  function bindPost() {
    var dlg = $("dlg"), btnNew = $("btnNew");
    if (!dlg || !btnNew) return;
    var err = $("dlgErr");
    var F = {
      nick: $("fNick"), type: $("fType"), title: $("fTitle"),
      link: $("fLink"), body: $("fBody")
    };

    function setLang(l) {
      var t = POST_T[l] || POST_T.zh;
      F.nick.placeholder = t.nick;
      F.title.placeholder = t.title;
      F.body.placeholder = t.body;
      $("fSend").textContent = t.send;
      $("fCancel").textContent = t.cancel;
      $("dlgT").textContent = t.dlg;
    }

    // 关键修复 ①：幂等 + 阻止冒泡，杜绝“点一下就关、再点没反应”
    function open(e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      if (!dlg.hidden) return;
      dlg.hidden = false;
      document.body.style.overflow = "hidden";   // 关键修复 ③：锁背景滚动
      err.textContent = "";
      setLang(lang);
      setTimeout(function () { F.nick.focus(); }, 0);
    }
    function close(e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      if (dlg.hidden) return;
      dlg.hidden = true;
      document.body.style.overflow = "";
    }

    function persistLocal(p) {
      var arr = [];
      try { arr = JSON.parse(localStorage.getItem(PEND_KEY) || "[]"); } catch (e) {}
      arr.push(p);
      try { localStorage.setItem(PEND_KEY, JSON.stringify(arr)); } catch (e) {}
    }

    function submit(e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      var t = POST_T[lang] || POST_T.zh;
      var p = {
        code: String(Date.now()) + "_" + String(Math.floor(Math.random() * 90000) + 10000),
        type: F.type.value,
        title: F.title.value.trim(),
        releaser: F.nick.value.trim(),
        link: F.link.value.trim(),
        content: F.body.value.replace(/\r\n/g, "\n")
      };
      if (!p.releaser || !p.title) { err.textContent = t.need; return; }
      if (p.content.length > 2000) { err.textContent = t.tooLong; return; }

      // 关键修复 ②：用 addEventListener，不占用 onclick，避免被互相覆盖
      fetch(API + "/api/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p)
      }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return loadPosts().then(function (r2) {
          state.posts = r2.posts || [];
          if (r2.source !== "api") saveLocal(state.posts);
          toast(t.ok);
          close();
          F.body.value = ""; F.title.value = "";
          render();
        });
      })["catch"](function () {
        persistLocal(p);
        saveLocal(state.posts.concat([p]));
        toast(t.pending);
        close();
        render();
      });
    }

    btnNew.addEventListener("click", open);
    $("fCancel").addEventListener("click", close);
    $("fSend").addEventListener("click", submit);
    // 只有点到遮罩本身才关，点弹窗内部不动
    dlg.addEventListener("click", function (e) { if (e.target === dlg) close(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !dlg.hidden) close();
    });
    // 回车提交（在输入框里按 Enter 即发布）
    [F.nick, F.title, F.link].forEach(function (el) {
      el.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(e); });
    });

    setLang(lang);
    postSetLang = setLang;
  }

  /* ---------- 7. 其它交互 ---------- */
  function bind() {
    $("langBtn").addEventListener("click", function () {
      lang = lang === "zh" ? "en" : "zh";
      if (postSetLang) postSetLang(lang);
      render();
    });

    document.querySelectorAll(".board").forEach(function (b) {
      b.addEventListener("click", function () {
        document.querySelectorAll(".board").forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        state.board = b.dataset.b;
        render();
      });
    });

    $("btnExport").addEventListener("click", function () {
      var blob = new Blob([toAtalk(state.posts)], { type: "text/plain;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "data.atalk";
      a.click();
      URL.revokeObjectURL(a.href);
    });

    $("btnImport").addEventListener("click", function () { $("fileIn").click(); });

    $("fileIn").addEventListener("change", function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var txt = String(r.result || "");
        var got = /^\s*ATALK3/m.test(txt) ? parseAtalk(txt) : (JSON.parse(txt).posts || []);
        if (!got.length) { alert("没有解析到帖子，检查一下文件内容？"); return; }
        state.posts = got;
        saveLocal(got);
        render();
        alert("已导入 " + got.length + " 条帖子");
      };
      r.readAsText(f, "utf-8");
      e.target.value = "";
    });

    // 邮箱：源码里不出现明文
    var mail = ["ixi17rc", "@", "outlook", ".com"].join("");
    var a = $("mailLink");
    a.href = "mailto:" + mail + "?subject=aTalk%20%E5%8F%8D%E9%A6%88";
  }

  /* ---------- 8. 启动 ---------- */
  function boot() {
    bind();          // 先绑事件：即使数据没回来，按钮也得能点
    bindPost();
    render();        // 先出一屏骨架/空态，避免白屏
    loadPosts().then(function (r) {
      state.posts = r.posts || [];
      if (r.source !== "api") saveLocal(state.posts);
      var b = $("badge");
      b.textContent = (I18N[lang][r.source]) || "";
      b.className = "badge " + r.source;
      render();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else boot();

  window.Atalk = { loadPosts: loadPosts, parseAtalk: parseAtalk, toAtalk: toAtalk };
})();
