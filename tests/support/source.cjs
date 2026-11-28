const fs = require('node:fs');
const path = require('node:path');

const scriptPath = path.resolve(__dirname, '../../ImageViewer.js');
const sections = {
  'shared/viewer/overlay-hotkeys': ['    // Modifier keys do not emit native key repeats.', "    document.addEventListener('keyup', e => {"],
  'chatgpt/retries': ['    const CHATGPT_RETRY_ATTEMPTS =', '    function createChatGPTGallery('],
  'shared/viewer/hotkey-image': ['    function pickBestVisibleEligibleImage()', '    // Find the target video for keyboard controls'],
  'shared/viewer/local-hotkeys': ['        let help = null;', "        window.addEventListener('hashchange'"],
  'shared/viewer/local-images': ['    function localImageName(', '    function initLocalImageViewer()'],
  'grok/imagine-random-video': [
    ['    function repairGrokSavedLinksAfterDeletion(', '    function hideImaginePostDomForDeletedMediaId('],
    ['    function isGrokImagineSavedPage()', '    /** Keep/Unkeep buttons'],
    ['    function pickRandomIndex(', '    function cancelImageNavigationSearch('],
    ['    function imaginePostFilmstripScrollEl()', '    function imaginePostIdFromFilmstripButton('],
    ['    function getImaginePostSelectedFilmstripButton()', '    function collectImaginePostFilmstripMediaIds('],
    ['    function handleViewerKeydown(', '    viewerKeydownHandler = (e) =>'],
  ],
  'shared/viewer/browser-fullscreen': [
    ['    async function toggleGalleryBrowserFullscreen()', '    function scrollToImage()'],
    ['    // Close overlay on real fullscreen exit.', '    // === VIDEO FULLSCREEN FUNCTIONALITY ==='],
  ],
  'shared/viewer/video-fullscreen': [
    ['    async function exitVideoFullscreen()', '    async function toggleGalleryBrowserFullscreen()'],
    ['    // Toggle fullscreen for video element', "    const IV_VIDEO_FS_BTN_ATTR ="],
    ['    // Apply styles to videos when entering fullscreen', '    function isKeyboardTypingTarget('],
  ],
  'shared/viewer/video-frame-copy': ['    function videoFramePng(', '    function applyOverlayImageFitMode()'],
  'shared/viewer/image-eligibility': [
    ['    function isChatGPTProfileImage(', '    function viewerImageSrcForNewTab('],
    ['    function isGeminiOptInResultSrc(', '    // Grok: chat cards use'],
    ['    function isExcludedImage(', '    function clearOverlay()'],
  ],
  'shared/viewer/image-target': ['    function imageFromEventTarget(', '    function viewerImageFromEventTarget('],
  'shared/viewer/image-collection': ['    function collectNavigableImages()', '    function pickRandomIndex('],
  'chatgpt/gallery': ['    function createChatGPTGallery(', '    // ChatGPT scrolls'],
  'chatgpt/navigation-debug': ['    function createChatGPTNavigationDebug()', '    // The timeline only mounts'],
  'shared/viewer/navigation': ['    function cancelImageNavigationSearch()', '    function navigateToRandomImage()'],
};

// Exercise the shipped functions without executing the userscript's site setup.
// Fail explicitly if a refactor changes a boundary; never silently test an empty slice.
function readSection(name) {
  const source = fs.readFileSync(scriptPath, 'utf8');
  const markers = sections[name];
  if (!markers) throw new Error(`Unknown source section: ${name}`);
  const fragments = typeof markers[0] === 'string' ? [markers] : markers;
  return fragments.map(([first, last]) => {
    const start = source.indexOf(first);
    const end = source.indexOf(last, start);
    if (start < 0 || end <= start || source.indexOf(first, start + 1) !== -1) {
      throw new Error(`Update tests/support/source.cjs: cannot locate ${name} in ImageViewer.js`);
    }
    return source.slice(start, end);
  }).join('\n');
}

module.exports = { readSection, scriptPath };
