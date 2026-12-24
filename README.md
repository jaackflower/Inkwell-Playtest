# Inkwell playtest

This is the playtest page for Inkwell, an app for playing solo tabletop RPGs, along with the test version of the app itself.

`index.html` is the page. GitHub Pages serves it as it is: one file, no build step, nothing loaded from anywhere else. The app lives in `app/`, and the page's *Open Inkwell* button points there. The *Send feedback* button opens a short Google Form, which doesn't need an account.

## Changing the links

`FEEDBACK_URL`, near the top of `index.html`, holds the Google Form's address. Leave it empty and the button reads "Feedback link coming soon" instead.

The *Open Inkwell* button's `href` is `app/`. Change it if the web build ever moves.

## Credits

Inkwell uses rules from Cairn (CC BY-SA 4.0) and White Box (OGL), rewritten in its own words. The full credits are on the app's Ref tab.

The heading font is Pirata One by Rodrigo Fuenzalida and Nicolas Massi, under the SIL Open Font Licence 1.1 (`assets/OFL.txt`). It has been subset and renamed "Blackletter", as the licence asks of changed copies.

The screenshots are of Inkwell.
