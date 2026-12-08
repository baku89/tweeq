// Entry of the build-free bundle (lib/browser/tweeq.js), which has every
// dependency but Vue inside. Pinia is re-exported so that a page can install
// the same copy Tweeq's stores use: `app.use(createPinia())`.
export * from './index'
export {createPinia} from 'pinia'
