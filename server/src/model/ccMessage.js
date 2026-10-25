export default class CcMessage {
  #simId;
  #areaId;
  #to;
  #descr;
  #msgType;
  #time;

  /**
   * @param {string} simId
   * @param {{CC_MSG: any}} msg
   */
  constructor(simId, msg) {
    const m = msg.CC_MSG;
    this.#simId = simId;
    this.#areaId = m.area_id;
    this.#to = m.to;
    this.#descr = m.descr;
    this.#msgType = m.msg_type;
    this.#time = m.time;
  }

  getSimId() { return this.#simId; }
  getAreaId() { return this.#areaId; }
  getTo() { return this.#to; }
  getDescr() { return this.#descr; }
  getMsgType() { return this.#msgType; }
  getTime() { return this.#time; }
}