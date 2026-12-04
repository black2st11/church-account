import { useState } from "react";
import { loginApi } from "../api/auth";

export default function LoginPage() {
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
    if (!res || res.status >= 400) {
      setPending(false);
      return setError(
        "로그인하지 못했습니다. 아이디와 비밀번호를 확인해주세요.",
      );
    }
    for (const storage of [localStorage, sessionStorage]) {
      storage.removeItem("access");
      storage.removeItem("refresh");
    }
    const storage = form.has("remember") ? localStorage : sessionStorage;
    storage.setItem("access", res.data.access);
    storage.setItem("refresh", res.data.refresh);
    window.location.reload();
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
          <label htmlFor="login-password">비밀번호</label>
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
              {visible ? "숨기기" : "표시"}
            </button>
          </div>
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
