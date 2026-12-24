"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendAck = sendAck;
function sendAck(ack, payload) {
    if (typeof ack === "function") {
        ack(payload);
    }
}
//# sourceMappingURL=socketAck.js.map