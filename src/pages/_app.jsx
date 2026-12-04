import Head from "next/head";
import "../index.css";
import "../App.css";

export default function AccountingApp({ Component, pageProps }) {
  return (
    <>
      <Head>
        <title>쉴만한교회 회계</title>
        <link rel="icon" href="/favicon.png" />
        <link rel="manifest" href="/manifest.json" />
      </Head>
      <Component {...pageProps} />
    </>
  );
}
