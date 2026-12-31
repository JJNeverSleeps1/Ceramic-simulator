# Forma

An interactive wheel-throwing practice studio. The site runs in a browser with WebGL 2. Its JavaScript, Three.js modules, fonts, images and ambient audio are all local to `dist/`. No build step or network dependency is needed at runtime.

## Run and test

Start the local server from the project directory with `npm start` (requires Python 3), then open [the studio](http://127.0.0.1:5173/). You can also serve `dist/` with any static HTTP server. Use `npm test` with Node 22 or later for the numerical and lesson tests.

## Practice

Select a technique to start immediately. **Learn** lets you jump directly to Center, Open, Widen, Pull or Shape. Each exercise loads prepared clay at that stage. Undo returns to your previous piece. The Easy, Medium and Hard ratings describe gesture precision in this simulator.

Turn on **Hands** to follow a right-handed demonstration for a counterclockwise wheel. Move the pointer along the same band of clay to see the wrists pivot around it. Moving from foot to lip adjusts the grip to the new slope. The two markers in **Cutaway** show the contact points on each side of the clay. Watch the pressure marker as you work and try to keep it in the gold band. The recommended pressure lightens as you approach the lip.

In **Open**, hold at the top center or drag down slowly. Moving your finger out leaves the deepest impression in place. Aim for a 7–11 mm floor. The simulator warns about a thin base and fails if you break through. During **Widen**, moving back toward the middle leaves the opening at its widest point. Cutaway starts on for both stages. Toggle it to see the outside.

The sound button controls the studio ambience, wheel motor, wet contact and collapse. Motor pitch varies with rpm. Wet friction fades as the fingers release. When a piece collapses, the clay sags audibly before striking the wheel. A taller pot produces a slightly lower, louder thud.

Hold a steady radius through a rotation, then release. Try the same movement quickly or hold at the outer edge. The balance meter responds to the change. **Retry step** restores the last supported state after a collapse. Drag off the clay to turn the piece. Use the rpm control to change the wheel speed. Carving and painting pause the wheel for detail work. Restart the wheel to draw bands.

The gallery is private to the browser and origin. The current draft is saved in local storage and named pieces in IndexedDB. Download an image before clearing site data. The local preview and hosted website use separate storage. The demo link `/?piece=jj` opens the painted example from the video on a separate wheel. This leaves the main draft intact. Choose **Finish piece** to save an edited copy in the same gallery.

## Model and limits

- The model tracks volume in 157 horizontal bands, including a solid foot. Each scene unit represents 50 mm. Pulling and shaping move a fixed quantity of clay. Trimming discards the cut portion. The mesh rounds the rim and adds small surface irregularities for appearance.
- The load estimate combines wall thinning, the weight above a band, overhang and a rotational term proportional to squared wheel speed. A separate estimate tracks uneven hand motion, reversals, sustained pressure and the first angular moment of off-center displacement. Pen pressure supplements pointer motion when available.
- The collapse animation shows loss of support. Thresholds and lesson targets are teaching approximations. This is not a calibrated constitutive model for a particular clay body. The hands are articulated demonstrations driven by the pointer’s angle around the wheel, the contact height and the local wall slope. Their poses follow changes in the profile and adapt to reach constraints. The pressure display estimates a single relative load. Separate physical finger forces, moisture, drying, thermal changes, glaze chemistry and kiln operation are outside the model. Carving and finishing preview surface changes.
- The throwing lessons draw on [Wheel Throwing in Cross Section](https://ceramicartsnetwork.org/daily/article/Wheel-Throwing-in-Cross-Section) and [Six Best Tips for Beginners Learning How to Wheel Throw](https://ceramicartsnetwork.org/daily/article/six-top-tips-for-beginners-learning-how-to-wheel-throw) from Ceramic Arts Network.
- The hand guide draws on [Skilled Centering](https://ceramicartsnetwork.org/pottery-making-illustrated/pottery-making-illustrated-article/Skilled-Centering), [Opening and Pulling Walls](https://human.libretexts.org/Courses/Coalinga_College/Introduction_to_Ceramics_Studio/07%3A_The_Potters_Wheel/7.03%3A_Opening_and_Pulling_Walls) and [Wheel Throwing Basics](https://www.valdosta.edu/colleges/arts/art/documents/BASICthowinginstructions.pdf#page=2).

## Files

`clay.js` and `physics.js` implement the profile and volume model. `balance.js`, `lesson.js` and `throwing.js` manage gestures, lessons and failure. `vessel.js`, `scene.js` and `wheel.js` render and animate the studio. `app.js` and `gallery.js` implement the controls and storage.

The rig in `assets/potter.glb` is an optimized adaptation of the CC0 [3D Human Hand Model](https://willitblender.dev/assets/1fda09d0-bcdd-4696-a555-aff3022443ea) made with WillItBlender. The hand pair shares the mesh and texture. `hands.js` poses its joints and shades the skin and slip. `contacts.js` and `pressure.js` calculate placement and relative pressure. `audio.js` controls sound playback.

Three.js r180 and its GLTFLoader, BufferGeometryUtils and SkeletonUtils modules are distributed under the MIT license. Cormorant Garamond and DM Sans are distributed under the SIL Open Font License. License files are included with those assets.
