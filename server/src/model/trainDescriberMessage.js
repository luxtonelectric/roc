export default class TrainDescriberMessage {
  #simId;
  #areaId;
  /** @type {string} */
  #from;
  /** @type {string} */
  #to;
  /** @type {string} */
  #descr;
  /** @type {string} */
  #msgType;
  #time;

  /**
   * @param {string} simId
   * @param {any} data Inner message payload (e.g. CA_MSG/CB_MSG/CC_MSG)
   */
  constructor(simId, data) {
    this.#simId = simId;
    this.#areaId = data.area_id;
    this.#from = data.from ?? null;
    this.#to = data.to ?? null;
    this.#descr = data.descr;
    this.#msgType = data.msg_type;
    this.#time = data.time;
  }

  getSimId() { return this.#simId; }
  getAreaId() { return this.#areaId; }
  getFrom() { return this.#from; }
  getTo() { return this.#to; }
  getDescr() { return this.#descr; }
  getMsgType() { return this.#msgType; }
  getTime() { return this.#time; }
}