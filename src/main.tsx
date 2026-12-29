import { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { motion } from "motion/react";
import {
  Eye,
  EyeOff,
  ArrowRight,
  ArrowUpRight,
  Package,
  ChartNoAxesCombined,
  LoaderCircle,
} from "lucide-react";
import { Button, Failure, api, type Row } from "./lib";
import "@fontsource-variable/inter";
import "./styles.css";
const workspace = () => import("./Workspace");
const Workspace = lazy(workspace);
function Splash({ percent, text }: { percent: number; text: string }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="splash"
    >
      <div>
        <div className="brand">
          <img src="/mark.svg" /> iStore
        </div>
        <div className="track">
          <motion.i animate={{ width: percent + "%" }} />
        </div>
        <div className="row">
          <small>{text}</small>
          <small>{percent}%</small>
        </div>
      </div>
    </motion.div>
  );
}
function Login({ done }: { done: () => Promise<void> }) {
  const [error, fail] = useState(""),
    [show, reveal] = useState(false),
    [busy, set] = useState(false);
  return (
    <main className="login">
      <div className="entry">
        <div className="brand">
          <img src="/mark.svg" />
          iStore
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (busy) return;
            set(true);
            fail("");
            try {
              await api("login", {
                username: f.get("username"),
                password: f.get("password"),
                remember: f.has("remember"),
              });
              await done();
            } catch (e) {
              fail((e as Error).message);
            } finally {
              set(false);
            }
          }}
        >
          <h1>Selamat datang</h1>
          <p>Masuk untuk mengelola stok dan penjualan toko.</p>
          <label>
            Username
            <input
              name="username"
              placeholder="Username Anda"
              autoComplete="username"
              required
              minLength={3}
            />
          </label>
          <label>
            Kata sandi
            <div className="pass">
              <input
                name="password"
                type={show ? "text" : "password"}
                placeholder="Kata sandi Anda"
                autoComplete="current-password"
                required
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Tampilkan atau sembunyikan kata sandi"
                onClick={() => reveal(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </Button>
            </div>
          </label>
          <label className="remember">
            <input type="checkbox" name="remember" /> Ingat saya selama 7 hari
          </label>
          {error && <Failure error={error} />}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? (
              <>
                <LoaderCircle className="animate-spin" />
                Memeriksa akun…
              </>
            ) : (
              <>
                Masuk
                <ArrowRight />
              </>
            )}
          </Button>
        </form>
        <small>iStore &nbsp; / &nbsp; Inventory & Sales</small>
      </div>
      <div className="showcase">
        <motion.div
          className="showInner"
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
        >
          <div className="sample">
            <div className="row">
              <span className="flex gap-2 items-center">
                <ChartNoAxesCombined /> Penjualan bulan ini
              </span>
              <span className="sampletag">Ilustrasi</span>
            </div>
            <div className="samplePrice">Rp248.500.000</div>
            <svg
              viewBox="0 0 440 154"
              className="curve"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="#13a77b" stopOpacity=".22" />
                  <stop offset="1" stopColor="#13a77b" stopOpacity=".01" />
                </linearGradient>
              </defs>
              {[20, 60, 100, 140].map((y) => (
                <path
                  key={y}
                  d={"M0 " + y + "H440"}
                  stroke="#e0e9e5"
                  strokeDasharray="4 4"
                />
              ))}
              <path
                d="M0 135Q23 133 40 108T80 102T127 92T166 69T218 75T259 63T302 48T352 39T395 31T440 8V154H0Z"
                fill="url(#fill)"
              />
              <path
                d="M0 135Q23 133 40 108T80 102T127 92T166 69T218 75T259 63T302 48T352 39T395 31T440 8"
                fill="none"
                stroke="#00855d"
                strokeWidth="3"
              />
            </svg>
            <div className="row text-xs text-slate-500">
              <span>01 Des</span>
              <span>08 Des</span>
              <span>15 Des</span>
              <span>22 Des</span>
              <span>31 Des</span>
            </div>
            <div className="sampleStock">
              <Package />
              <div>
                <small>Stok tersedia</small>
                <strong>86 unit</strong>
              </div>
              <ArrowUpRight />
            </div>
          </div>
          <h2>Satu IMEI, satu riwayat.</h2>
          <p>
            Lacak setiap iPhone sejak diterima dari pemasok sampai terjual dan
            masuk masa garansi.
          </p>
        </motion.div>
      </div>
    </main>
  );
}
function App() {
  const [stage, step] = useState(0),
    [progress, mark] = useState(0),
    [error, fail] = useState(""),
    [data, set] = useState<Row>();
  async function enter() {
    step(2);
    mark(0);
    try {
      const [catalog] = await Promise.all([
        api("catalog").then((d) => {
          mark((p) => p + 65);
          return d;
        }),
        workspace().then(() => mark((p) => p + 35)),
      ]);
      set(catalog);
      step(3);
      requestAnimationFrame(() => requestAnimationFrame(() => step(4)));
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
      .then(enter)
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
      <div className="splash">
        <Failure error={error} retry={() => location.reload()} />
      </div>
    );
  if (stage === 1) return <Login done={enter} />;
  const loader = (
    <Splash
      percent={progress}
      text={
        stage === 0
          ? "Memeriksa sesi"
          : stage === 2
            ? "Memuat ruang kerja"
            : "Siap"
      }
    />
  );
  return stage === 4 && data ? (
    <Suspense fallback={loader}>
      <Workspace initial={data} exit={exit} />
    </Suspense>
  ) : (
    loader
  );
}
createRoot(document.getElementById("root")!).render(<App />);
