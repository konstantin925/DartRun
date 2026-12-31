import {handleStripeWebhook} from '../server/dispatch.js';
export function POST(request){return handleStripeWebhook(request)}
