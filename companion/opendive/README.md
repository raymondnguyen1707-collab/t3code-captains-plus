# OpenDive desk

The hands of the T3 voice assistant (Ctrl+D): it sees the screen and uses the mouse and keyboard for one request, then quits. A cut-down fork of [Alezander9/OpenDive](https://github.com/Alezander9/OpenDive) at `e1df440` (MIT).

```sh
OpenDive do "mở Safari và tìm thời tiết Hà Nội"   # prints XONG: … or CHƯA XONG: …
OpenDive stop          # or Esc Esc, or the stop button at the top of the screen
OpenDive permissions   # asks macOS for Screen Recording and Accessibility
OpenDive login         # signs in to a Claude subscription, once
```

The command is `/Applications/OpenDive.app/Contents/MacOS/OpenDive`. Build and install: `./build.sh` (needs Go and Xcode). Release package: `./build.sh package <folder>`. Remove: `./build.sh remove`. Needs macOS 26.

## Model

In this order: the Messages API at the address in `~/.opendive/url` (key `NINEROUTER_API_KEY` or `ANTHROPIC_API_KEY` from `~/.zshenv`), Anthropic's API with `ANTHROPIC_API_KEY`, else your own Claude subscription after `OpenDive login`. Another model: write its name in `~/.opendive/model`.

## Safety

- Before a press on a button that sends, deletes, buys, posts, shares or confirms, and before Return that may send from a page, a dialog asks. No answer in a minute is no. It does **not** know an icon without words when nothing was typed, or words outside its list.
- To turn the questions off: `touch ~/.opendive/no-ask`. Then a misheard request can send or delete with no one to stop it. Remove the file to be asked again.
- Money is always asked, and no file turns that off: a button that pays, orders, subscribes or moves money or shows a price; a press that starts a picture, a video or a sound that uses credits; a press that settles a step on a payment, bank or ads page; every such press in a request that speaks of money or after a card number is typed; and the model's own questions about money. It knows money by words, prices and page addresses, so an icon without a word in an app it does not know can still pass.
- Chat, mail and password apps are left out of the frames; they, terminals, T3 and System Settings take no input. This does **not** cover web versions, such as Gmail in a browser.
- Text on the screen is data for the model, but a model can still be misled by it.
- Your hand on the mouse, a click or a key stops what it is doing.
- What it sees is sent to the model you chose. No picture is saved; `~/.opendive/runs` keeps the text of each run.

## Screens

With more than one screen a run sees and clicks one: the one with the pointer when it starts, or the one the request names (`màn dọc`, `màn ngang`, `màn chính`, `màn phụ`, `màn kia`).

## Tests

`go test ./input ./guard ./tick ./overlay ./command` needs nothing.
