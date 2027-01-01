import { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  AnimatePresence,
  MotionConfig,
  motion,
} from "motion/react";
import {
  Eye,
  EyeOff,
  ArrowRight,
  LoaderCircle,
  Check,
  AlertTriangle,
  User,
  Lock,
  ShoppingBag,
  Smartphone,
} from "lucide-react";
import { Button, Failure, api, type Row } from "./lib";
import "@fontsource-variable/inter";
import "./styles.css";
import "./interactions.css";

const workspace = () => import("./Workspace");
const Workspace = lazy(workspace);

function AmbientWaves() {
  return (
    <div className="loginWaves" aria-hidden="true">
      <svg
        className="waveTop"
        viewBox="0 0 900 420"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="blueRibbon1" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0" />
            <stop offset="45%" stopColor="#2563eb" stopOpacity="0.65" />
            <stop offset="80%" stopColor="#38bdf8" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.9" />
          </linearGradient>
          <filter id="glowBlue" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="14" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <motion.path
          d="M 180 340 C 390 280, 620 210, 880 -20"
          stroke="url(#blueRibbon1)"
          strokeWidth="6"
          filter="url(#glowBlue)"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.path
          d="M 240 370 C 460 300, 670 230, 910 20"
          stroke="url(#blueRibbon1)"
          strokeWidth="2"
          strokeOpacity="0.55"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.7 }}
          transition={{ duration: 1.3, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <svg
        className="waveBottom"
        viewBox="0 0 700 320"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="blueRibbon2" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#2563eb" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <motion.path
          d="M -40 40 C 90 150, 220 230, 420 330"
          stroke="url(#blueRibbon2)"
          strokeWidth="5"
          filter="url(#glowBlue)"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 1.15, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
    </div>
  );
}

function Splash({ percent, text }: { percent: number; text: string }) {
  return (
    <motion.div
      key="splash"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.22 }}
      className="splash obsidianSplash"
    >
      <AmbientWaves />
      <div className="splashBox">
        <div className="brand">
          <motion.span
            layoutId="brand-mark"
            className="brandBadge"
            animate={{ scale: [1, 1.06, 1] }}
            transition={{
              scale: { duration: 1.4, repeat: Infinity, ease: "easeInOut" },
              layout: { type: "spring", stiffness: 340, damping: 28 },
            }}
          >
            <Smartphone />
          </motion.span>
          <motion.span layoutId="brand-text">iStore</motion.span>
        </div>
        <div className="track obsidianTrack">
          <motion.i
            initial={{ width: "0%" }}
            animate={{ width: percent + "%" }}
            transition={{ type: "spring", stiffness: 120, damping: 22 }}
          />
        </div>
        <div className="row">
          <small>{text}</small>
          <small style={{ fontVariantNumeric: "tabular-nums" }}>
            {percent}%
          </small>
        </div>
      </div>
    </motion.div>
  );
}

function Login({ done }: { done: () => Promise<void> }) {
  const [error, fail] = useState(""),
    [show, reveal] = useState(false),
    [status, setStatus] = useState<"idle" | "busy" | "ok">("idle"),
    [caps, setCaps] = useState(false),
    [shake, bump] = useState(0);

  const busy = status !== "idle";

  return (
    <motion.main
      key="login"
      className="obsidianLogin"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <AmbientWaves />

      <div className="loginTopBrand">
        <motion.span
          layoutId="brand-mark"
          className="brandBadge"
          transition={{ type: "spring", stiffness: 340, damping: 28 }}
        >
          <Smartphone />
        </motion.span>
        <div>
          <motion.strong layoutId="brand-text">iStore</motion.strong>
          <small>Inventory &amp; Sales</small>
        </div>
      </div>

      <section className="loginGlass">
        <div className="loginVisual">
          <div className="phoneGlow" aria-hidden="true" />
          <img
            src="/iphone-hero.png"
            alt="iStore iPhone Pro"
            className="phoneHero"
          />
          <div className="visualCaption">
            <span>Satu IMEI, satu riwayat</span>
            <small>Lacak stok, penjualan &amp; garansi iPhone</small>
          </div>
        </div>

        <div className="loginDivider" aria-hidden="true" />

        <form
          className="loginForm"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (busy) return;
            setStatus("busy");
            fail("");
            try {
              await api("login", {
                username: f.get("username"),
                password: f.get("password"),
                remember: f.has("remember"),
              });
              setStatus("ok");
              await new Promise((r) => setTimeout(r, 340));
              await done();
            } catch (e) {
              setStatus("idle");
              fail((e as Error).message);
              bump((n) => n + 1);
            }
          }}
        >
          <span className="loginPill">
            <ShoppingBag /> iStore
          </span>
          <h1>Selamat Datang</h1>
          <p>
            Masuk ke akun Anda untuk mengelola stok, transaksi penjualan, dan
            laporan toko.
          </p>

          <div className="glassField">
            <User className="fieldIcon" />
            <input
              name="username"
              placeholder="Username Anda"
              autoComplete="username"
              aria-label="Username"
              required
              minLength={3}
            />
          </div>

          <div className="glassFieldWrap">
            <div className="glassField">
              <Lock className="fieldIcon" />
              <input
                name="password"
                type={show ? "text" : "password"}
                placeholder="Kata sandi"
                autoComplete="current-password"
                aria-label="Kata sandi"
                required
                onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
                onKeyDown={(e) => setCaps(e.getModifierState("CapsLock"))}
              />
              <button
                type="button"
                className="eyeToggle"
                aria-label="Tampilkan atau sembunyikan kata sandi"
                onClick={() => reveal(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
            <AnimatePresence>
              {caps && (
                <motion.small
                  className="capsWarn"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                >
                  <AlertTriangle /> Caps Lock aktif
                </motion.small>
              )}
            </AnimatePresence>
          </div>

          <div className="loginMeta">
            <label className="remember">
              <input type="checkbox" name="remember" /> Ingat saya selama 7 hari
            </label>
          </div>

          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                key={shake}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: [0, -6, 6, -4, 4, 0] }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.32 }}
              >
                <Failure error={error} />
              </motion.div>
            )}
          </AnimatePresence>

          <Button
            type="submit"
            variant="primary"
            className="loginSubmit"
            disabled={busy}
          >
            <AnimatePresence mode="wait" initial={false}>
              {status === "busy" ? (
                <motion.span
                  key="busy"
                  className="btnState"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.14 }}
                >
                  <LoaderCircle className="animate-spin" />
                  Memeriksa akun…
                </motion.span>
              ) : status === "ok" ? (
                <motion.span
                  key="ok"
                  className="btnState"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                >
                  <Check />
                  Berhasil masuk
                </motion.span>
              ) : (
                <motion.span
                  key="idle"
                  className="btnState"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.14 }}
                >
                  Login
                  <ArrowRight />
                </motion.span>
              )}
            </AnimatePresence>
          </Button>

          <div className="loginFoot">
            iStore Retail Workspace &middot; Akses kasir &amp; gudang
          </div>
        </form>
      </section>
    </motion.main>
  );
}

function App() {
  const [stage, step] = useState(0),
    [progress, mark] = useState(0),
    [error, fail] = useState(""),
    [data, set] = useState<Row>();
  async function enter(fromLogin = false) {
    step(2);
    mark(fromLogin ? 18 : 25);
    try {
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const minLoad = fromLogin ? wait(760) : Promise.resolve();
      const [catalog] = await Promise.all([
        api("catalog").then((d) => {
          mark((p) => Math.max(p, 68));
          return d;
        }),
        workspace().then(() => mark((p) => Math.max(p, 88))),
        minLoad,
      ]);
      mark(100);
      set(catalog);
      step(3);
      await wait(fromLogin ? 220 : 60);
      step(4);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  function exit() {
    set(undefined);
    step(1);
    location.hash = "";
  }
  useEffect(() => {
    mark(20);
    api("session")
      .then(() => enter(false))
      .catch((e) => {
        if (e.message.includes("Masuk untuk")) {
          mark(100);
          requestAnimationFrame(() => requestAnimationFrame(exit));
        } else fail(e.message);
      });
    window.addEventListener("expired", exit);
    return () => window.removeEventListener("expired", exit);
  }, []);
  if (error)
    return (
      <div className="splash obsidianSplash">
        <Failure error={error} retry={() => location.reload()} />
      </div>
    );
  const loader = (
    <Splash
      percent={progress}
      text={
        stage === 0
          ? "Memeriksa sesi…"
          : stage === 2
            ? progress < 60
              ? "Memuat katalog & stok…"
              : "Menyiapkan ruang kerja…"
            : "Siap!"
      }
    />
  );
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        {stage === 1 ? (
          <Login key="login" done={() => enter(true)} />
        ) : stage === 4 && data ? (
          <motion.div
            key="workspace"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
          >
            <Suspense fallback={loader}>
              <Workspace initial={data} exit={exit} />
            </Suspense>
          </motion.div>
        ) : (
          loader
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
