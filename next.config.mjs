export default {
  async redirects() {
    return [
      {
        source: "/api/history/camera",
        destination: "/camera",
        permanent: false,
      },
    ];
  },
};
