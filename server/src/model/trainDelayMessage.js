/** @typedef {import("../stomp").TrainDelayUpdate} TrainDelayUpdate */
export default class TrainDelayMessage {
  #simId;
  #headcode;
  #uid;
  #delay;

  /**
   * @param {string} simId
   * @param {{train_delay: TrainDelayUpdate}} msg
   */
  constructor(simId, msg) {
    this.#simId = simId;
    this.#headcode = msg.train_delay.headcode;
    this.#uid = msg.train_delay.uid;
    this.#delay = msg.train_delay.delay;
  }

  getUID() {
    return this.#uid;
  }

  getSimId() {
    return this.#simId;
  }

  getSUID() {
    return this.#simId + this.#uid;
  }

  getHeadcode() {
    return this.#headcode;
  }

  getDelay() {
    return this.#delay;
  }
}