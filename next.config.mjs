export default {
  async redirects() {
    return [
      {
        source: "/history/camera",
        has: [{ type: "host", value: "api\\.smh-church\\.site" }],
        destination: "https://account.smh-church.site/camera",
        permanent: false,
      },
      {
        source: "/api/history/camera",
        destination: "/camera",
        permanent: false,
      },
    ];
  },
};
