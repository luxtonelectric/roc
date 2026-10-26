// @ts-check

/** @typedef {import("./model/trainLocationMessage.js").default} TrainLocationMessage */
/** @typedef {import("./phonemanager.js").default} PhoneManager */
/** @typedef {import("./model/trainDescriberMessage.js").default} TrainDescriberMessage */

import chalk from 'chalk';
import Train from "./model/train.js";
import Location from './model/location.js';
import ROCManager from './ROCManager.js';

export default class TrainManager{

  /** @type {Train[]} */
  #trains = [];

  /** @type {PhoneManager | null} */
  #phoneManager = null;

  /** @type {ROCManager | null} */
  #gameManager = null;

  /**
   *
   * @param {PhoneManager} phoneManager
   */
  setPhoneManager(phoneManager) {
    this.#phoneManager = phoneManager;
  }

  /**
   *
   * @param {ROCManager} gameManager
   */
  setGameManager(gameManager) {
    this.#gameManager = gameManager;
  }

  /**
   * @param {string} simId
   * @param {string} location
   */
  getPanelFromLocation(simId, location) {
    if (!this.#gameManager) {
      console.error(chalk.red("TrainManager: No game manager set, cannot get panel from location"));
      return null;
    }

    const sim = this.#gameManager.getSimById(simId);

    if (!sim) {
      console.error(chalk.red("TrainManager: No sim found for simId", simId));
      return null;
    }

    if (sim.panels.length === 1) {
      return sim.panels[0].id
    }
    return sim.getPanelByLocation(location)
  }

  /**
   * 
   * @param {TrainLocationMessage} message 
   */
  handleTrainLocationMessage(message) {
    const train = this.#trains.find(t => t.getSUID() === message.getSUID())
    if(train) {
      if(train.getHeadcode() !== message.getHeadcode()) {
        console.log('Headcode has changed updating train');
        train.setHeadcode(message.getHeadcode());
        const phone = train.getPhone();
        phone.setName(message.getHeadcode());
      }

      const panel = this.getPanelFromLocation(message.getSimId(), message.getLocation())
      if (panel && panel !== train.getLocation()?.panelId) {
        train.setLocation(new Location(message.getSimId(), panel))
      }

    } else {
      //TODO The train could have arrived from a chained sim and might not be new...
      this.addNewTrainFromMessage(message)
    }
  }

  /**
   * 
   * @param {TrainLocationMessage} message 
   */
  addNewTrainFromMessage(message) {
    if (!this.#phoneManager) {
      console.error(chalk.red("TrainManager: No phone manager set, cannot add new train"));
      return;
    }

    const train = new Train(message.getSimId(),message.getUID(),message.getHeadcode());
    const phone = this.#phoneManager.generatePhoneForTrain(train);
    train.setPhone(phone);
    const panel = this.getPanelFromLocation(message.getSimId(), message.getLocation())
    train.setLocation(new Location(message.getSimId(), panel));
    this.#trains.push(train);
  }

    /**
   * 
   * @param {TrainDescriberMessage} message 
   */
  handleTrainDescriberMessage(message) {
    if (!this.#gameManager || !this.#phoneManager) {
      console.error(chalk.red("TrainManager: Manager missing, cannot handle train describer message"));
      return;
    }

    const sim = this.#gameManager.getSimById(message.getSimId());
    switch(message.getMsgType()) {
      case 'CB':
        console.log(chalk.yellowBright(`CB message received for ${message.getSimId()} at ${message.getTime()}: ${message.getDescr()}`));
        // We filter because headcode may not be unique.
        const trains = this.#trains.filter(t => t.getHeadcode() === message.getDescr())
        trains.forEach(train => {
          if(train.getLocation()?.simId === message.getSimId()) {
            //Trains is in the sim that sent the message, so we can delete it from the list of trains.
            this.#trains = this.#trains.filter(t => t !== train);
            this.#phoneManager.sendPhonebookUpdateToAllUsers();
          }
        });
        break;
      case 'CA':
        console.log(chalk.yellowBright(`CA message received for ${message.getSimId()} at ${message.getTime()}: ${message.getDescr()}`));
        break;
      case 'CC':
        console.log(chalk.yellowBright(`CC message received for ${message.getSimId()} at ${message.getTime()}: ${message.getDescr()}`));
        break;
      default:
        console.log(chalk.redBright(`Unhandled message type: ${message.getMsgType()}`));
    }
  }
}