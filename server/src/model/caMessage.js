export default class CaMessage {
  #simId;
  #areaId;
  #from;
  #to;
  #descr;
  #msgType;
  #time;

  /**
   * @param {string} simId
   * @param {{CA_MSG: any}} msg
   */
  constructor(simId, msg) {
    const m = msg.CA_MSG;
    this.#simId = simId;
    this.#areaId = m.area_id;
    this.#from = m.from;
    this.#to = m.to;
    this.#descr = m.descr;
    this.#msgType = m.msg_type;
    this.#time = m.time;
  }

  getSimId() { return this.#simId; }
  getAreaId() { return this.#areaId; }
  getFrom() { return this.#from; }
  getTo() { return this.#to; }
  getDescr() { return this.#descr; }
  getMsgType() { return this.#msgType; }
  getTime() { return this.#time; }
}