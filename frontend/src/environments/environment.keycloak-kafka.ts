import { environment as secured } from './environment.keycloak';

export const environment = { ...secured, kafkaAnalytics: true };
