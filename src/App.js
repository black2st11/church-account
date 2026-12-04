import { useEffect, useState } from "react";
import ListPage from "./page/ListPage";
import LoginPage from "./page/LoginPage";
import { isLoginedApi, refreshTokenApi, tokenStorage } from "./api/auth";

export default function App({ Screen = ListPage }) {
  const [authenticated, setAuthenticated] = useState(null);
  useEffect(() => {
    async function checkLogin() {
      const storage = tokenStorage();
      const access = storage.getItem("access");
      const refresh = storage.getItem("refresh");
      if (!access && !refresh) return setAuthenticated(false);
      try {
        const verified = access ? await isLoginedApi({ access }) : null;
        if (!verified || verified.status === 401) {
          if (!refresh) return setAuthenticated(false);
          const refreshed = await refreshTokenApi({ refresh });
          if (refreshed.status !== 200) return setAuthenticated(false);
          if (refreshed.data.refresh) storage.setItem("refresh", refreshed.data.refresh);
          storage.setItem("access", refreshed.data.access);
        } else if (verified.status !== 200) {
          return setAuthenticated(false);
        }
        setAuthenticated(true);
      } catch {
        setAuthenticated(false);
      }
    }
    checkLogin();
  }, []);
  if (authenticated === null) return null;
  return authenticated ? <Screen /> : <LoginPage onAuthenticated={() => setAuthenticated(true)} />;
}
