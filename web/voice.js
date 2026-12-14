/* =====================================================================
   Kavach voice helpers — thin wrapper over the browser Web Speech API.
   window.KavachVoice exposes:
     speak(text, lang, {onStart, onEnd}) -> Promise   (resolves when done / muted / failed)
     cancel(), setMuted(bool), isMuted()
     sttSupported (bool)
     listen({lang, onInterim, onFinal, onError, onEnd}) -> {stop(), abort()} | null
   Everything degrades silently: if speech is unavailable the UI keeps
   working with text input and quick-reply chips.
   ===================================================================== */
(function () {
  "use strict";

  var synth = window.speechSynthesis || null;
  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var muted = false;
  var voices = [];
  var speakToken = 0; // increments on every speak/cancel so stale callbacks are ignored

  function loadVoices() {
    try { voices = synth ? synth.getVoices() || [] : []; } catch (e) { voices = []; }
  }
  if (synth) {
    loadVoices();
    // Chrome loads voices asynchronously.
    if (typeof synth.addEventListener === "function") synth.addEventListener("voiceschanged", loadVoices);
    else synth.onvoiceschanged = loadVoices;
  }

  /** Pick the best voice for a BCP-47 tag: exact match, then same language, prefer local voices. */
  function pickVoice(lang) {
    if (!voices.length) loadVoices();
    if (!voices.length || !lang) return null;
    var want = lang.toLowerCase().replace("_", "-");
    var base = want.split("-")[0];
    function norm(v) { return (v.lang || "").toLowerCase().replace("_", "-"); }
    var exact = voices.filter(function (v) { return norm(v) === want; });
    var same = exact.length ? exact : voices.filter(function (v) { return norm(v).split("-")[0] === base; });
    if (!same.length) return null;
    // Prefer Google/Microsoft "natural"-sounding voices when there are several.
    same.sort(function (a, b) { return score(b) - score(a); });
    return same[0];
    function score(v) {
      var n = (v.name || "").toLowerCase(), s = 0;
      if (/natural|neural|online/.test(n)) s += 3;
      if (/google/.test(n)) s += 2;
      if (/female|swara|kalpana|heera|neerja/.test(n)) s += 1;
      return s;
    }
  }

  /** Split long text into sentence-sized chunks (Chrome cuts off utterances after ~15 s). */
  function chunk(text) {
    var parts = String(text).match(/[^।.!?？]+[।.!?？]*\s*/g) || [String(text)];
    var out = [], buf = "";
    parts.forEach(function (p) {
      if ((buf + p).length > 180 && buf) { out.push(buf.trim()); buf = ""; }
      buf += p;
    });
    if (buf.trim()) out.push(buf.trim());
    return out;
  }

  function cancel() {
    speakToken++;
    if (synth) { try { synth.cancel(); } catch (e) { /* ignore */ } }
  }

  function speak(text, lang, cb) {
    cb = cb || {};
    cancel();
    var token = speakToken;
    if (!synth || muted || !text) {
      return Promise.resolve(false);
    }
    var voice = pickVoice(lang);
    var chunks = chunk(text);
    var started = false;

    return new Promise(function (resolve) {
      var i = 0;
      function finish(ok) {
        if (token === speakToken && cb.onEnd) cb.onEnd();
        resolve(ok);
      }
      function next() {
        if (token !== speakToken) return finish(false); // cancelled
        if (i >= chunks.length) return finish(true);
        var u = new SpeechSynthesisUtterance(chunks[i++]);
        if (lang) u.lang = lang;
        if (voice) u.voice = voice;
        u.rate = 0.95; // slightly slower: our persona is 67
        // Safety net: some browsers never fire onend. Estimate generously.
        var guard = setTimeout(function () { done(); }, 4000 + u.text.length * 120);
        var fired = false;
        function done() { if (fired) return; fired = true; clearTimeout(guard); next(); }
        u.onstart = function () {
          if (!started && token === speakToken) { started = true; if (cb.onStart) cb.onStart(); }
        };
        u.onend = done;
        u.onerror = done;
        try { synth.speak(u); } catch (e) { done(); }
      }
      next();
    });
  }

  function listen(opts) {
    if (!Recognition) return null;
    var rec;
    try { rec = new Recognition(); } catch (e) { return null; }
    rec.lang = opts.lang || "hi-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    var finalText = "";
    var errored = false;

    rec.onresult = function (ev) {
      var interim = "";
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (opts.onInterim) opts.onInterim((finalText + " " + interim).trim());
    };
    rec.onerror = function (ev) {
      errored = true;
      if (opts.onError) opts.onError(ev && ev.error ? ev.error : "unknown");
    };
    rec.onend = function () {
      if (!errored && finalText.trim() && opts.onFinal) opts.onFinal(finalText.trim());
      if (opts.onEnd) opts.onEnd(!errored && !!finalText.trim());
    };
    try { rec.start(); } catch (e) {
      if (opts.onError) opts.onError("start-failed");
      if (opts.onEnd) opts.onEnd(false);
      return null;
    }
    return {
      stop: function () { try { rec.stop(); } catch (e) { /* ignore */ } },
      abort: function () { errored = true; try { rec.abort(); } catch (e) { /* ignore */ } }
    };
  }

  window.KavachVoice = {
    speak: speak,
    cancel: cancel,
    setMuted: function (m) { muted = !!m; if (muted) cancel(); },
    isMuted: function () { return muted; },
    ttsSupported: !!synth,
    sttSupported: !!Recognition,
    listen: listen
  };
})();
