# Lessons

What really happened in earlier projects, and the rule that came out of it. Read it once at the start of an M or L
project. Add to it when a project teaches something that holds for others. No client names, no private details.

| What happened | Rule |
|---|---|
| The release was built for one host. Then it turned out that it should live on the owner's own website, and part of the work was thrown away | Ask in stage 1 where it lives and how people get it |
| The reader for player lists passed hundreds of tests. The first real list from a real person was read as one single player | Get 3 to 5 real examples before building. Invented ones share your assumptions |
| The owner asked "can people add their photos?". The answer recommended leaving it out. They wanted it | A question about a feature is usually a wish. Say what it takes, offer to build it |
| A small feature (a photo per player) could have wiped photos when an older backup was restored, and reset ratings on saving. A review of the plan found both before any code existed | Anything that touches saved data gets a written plan and a review first |
| Tapping a picture worked in every browser test. On Android it would have jumped to the wrong place. A reviewer found it by reading the platform's own source, an emulator proved the fix | Tests in a computer browser say little about phones. Test on the real platform before release |
| The emulator showed three more things no other test had seen: an unreadable clock, a number cut off with large text, a screen that opened scrolled down | Look at the screenshots of every device run, also when it is green |
| An almost final check failed. The product was right, the test script had looked before the app was ready | Find out which of the two is wrong before changing either |
| After an update the older version could no longer read the data | Know before publishing if there is a way back. If not, test the upgrade from the live version in the middle of real use, and tell the owner |
| Teaser and tutorial were finished, then the logo changed. All footage was made again | Launch material comes last, and is made so that it can be rendered again |
| Tests ran for a long time one after the other | Split slow checks, run them side by side, give every step a time limit |
| A visit counter was added to a product whose privacy page said that nothing is counted. Both had to change in the same release | Whenever something new is stored, sent or counted, the privacy text is part of the change |
| Questions without an answer (which phone? is the name free?) were carried from report to report | Every open question gets a default and the moment it starts to block |
| Numbers on a mockup were impossible under the real rules | Numbers come from the real calculation. List mistakes in a mockup, do not copy them |
| The app shares its address with other apps. One of them would have deleted the app's offline copy | Check what else runs at an address, before and after a release |
| One browser test failed once in six runs. The app was right, the test was wrong, and one single green run would have hidden it | Repeat the whole set before a release, to find tests that fail only sometimes |
| Two well-known free hosts turned out not to allow paid use | Read what the host allows before the plan depends on it |
| Losing the signing key would mean that everybody has to delete the app, and their data with it | Two safe copies of every key that cannot be replaced, one with the owner |
