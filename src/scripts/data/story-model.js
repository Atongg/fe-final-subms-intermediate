import { addStory, getStoryDetail } from './api.js';

class StoryModel {
  static async addStory({ description, photo, lat, lon }) {
    return await addStory({ description, photo, lat, lon });
  }

  static async getStoryDetail(id) {
    return await getStoryDetail(id);
  }
}

export default StoryModel;
