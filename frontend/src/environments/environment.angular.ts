// Direct, cross-origin calls for the exercise: Angular :4200 -> Spring Boot :8083.
export const environment = {
  keycloak: false,
  productsApiUrl: 'http://localhost:8083/products',
  catalogOnly: true,
  kafkaAnalytics: false,
};
