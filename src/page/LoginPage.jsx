import { useState } from "react";
import { FiEye, FiEyeOff } from "react-icons/fi";
import { isLoginedApi, loginApi } from "../api/auth";

export default function LoginPage({ onAuthenticated }) {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function login(event) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    const res = await loginApi({
      id: form.get("id"),
      password: form.get("password"),
    }).catch(() => null);
    if (res?.status !== 200 || typeof res.data?.access !== "string" || typeof res.data?.refresh !== "string") {
      setPending(false);
      return setError(
        res?.status === 401 ? "아이디와 비밀번호를 확인해주세요." : "로그인 서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해주세요.",
      );
    }
    const verified = await isLoginedApi({ access: res.data.access }).catch(() => null);
    if (verified?.status !== 200) {
      setPending(false);
      return setError("로그인 정보는 일치하지만 세션을 확인하지 못했습니다. 잠시 뒤 다시 시도해주세요.");
    }
    for (const storage of [localStorage, sessionStorage]) {
      storage.removeItem("access");
      storage.removeItem("refresh");
    }
    const storage = form.has("remember") ? localStorage : sessionStorage;
    storage.setItem("access", res.data.access);
    storage.setItem("refresh", res.data.refresh);
    onAuthenticated();
  }
  return (
    <main className="login-shell">
      <section className="login-panel">
        <h1>회계 장부 로그인</h1>
        <form onSubmit={login} className="field-stack">
          <label>
            아이디
            <input name="id" autoComplete="username" required />
          </label>
          <div className="password-group"><label htmlFor="login-password">비밀번호</label>
          <div className="password-field">
            <input
              id="login-password"
              name="password"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              aria-label="비밀번호 표시"
              aria-pressed={visible}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
            </button>
          </div></div>
          <label className="check">
            <input type="checkbox" name="remember" defaultChecked /> 자동로그인
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={pending}>
            {pending ? "로그인 중…" : "로그인"}
          </button>
        </form>
      </section>
    </main>
  );
}
