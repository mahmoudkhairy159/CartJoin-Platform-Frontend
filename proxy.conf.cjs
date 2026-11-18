module.exports = {
  "/api/**": {
    "target": "http://127.0.0.1:8000",
    "secure": false,
    "changeOrigin": true
  },
  "/product-demo/**": {
    "target": `http://127.0.0.1:${process.env.PRODUCT_DEMO_PORT || 4315}`,
    "secure": false,
    "changeOrigin": false
  },
  "^/docs/(?!$|\\?|(?:en|ar)/?(?:\\?|$))": {
    "target": "http://127.0.0.1:3100",
    "secure": false,
    "changeOrigin": true
  }
};
