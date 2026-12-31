import {handlePayments} from '../server/payments.js';
export function POST(request){return handlePayments(request)}
