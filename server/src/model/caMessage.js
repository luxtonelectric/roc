import TrainDescriberMessage from './trainDescriberMessage.js';

export default class CaMessage extends TrainDescriberMessage {
  /**
   * @param {string} simId
   * @param {{CA_MSG: any}} msg
   */
  constructor(simId, msg) {
    super(simId, msg.CA_MSG);
  }
}