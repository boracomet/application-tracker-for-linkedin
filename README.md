<p align="center"><img src="icons/logo.svg" width="96" alt=""></p>

<h1 align="center">Application Tracker for LinkedIn</h1>

<p align="center">How many of your job applications were actually viewed? This Chrome extension counts them.</p>

<p align="center"><a href="https://boracomet.github.io/application-tracker-for-linkedin/"><b>Install page and intro video</b></a></p>

[![Cover of the intro video: You applied. Did they look?](assets/video-cover.jpg)](https://boracomet.github.io/application-tracker-for-linkedin/)

> [!IMPORTANT]
> **The numbers do not show everything.** They only cover views and resume downloads on LinkedIn. Companies may use other hiring tools, reply to you by email, or download your resume without LinkedIn telling you. “Not viewed” does not prove that nobody looked at your application.

## What it does

- Reads your **Applied** list and counts all applications, the ones that were viewed, the ones where your resume was downloaded, and jobs that were reposted without a view.
- Opens the results inside LinkedIn: applications by month, companies that viewed you the most or never did, and a searchable archive. You can download them as HTML, PDF or JSON.
- Labels job posts: green for jobs you applied to, yellow for companies where you applied to another job.
- Puts up a holiday tree from December 1 to January 10. Blue Santa included.

It works when LinkedIn is set to English or Turkish.

## Install

**[Download the ZIP](https://boracomet.github.io/application-tracker-for-linkedin/application-tracker.zip)** and follow these steps.

![Animation of the steps: unpack the ZIP, open chrome://extensions, turn on Developer mode, press Load unpacked, select the folder](assets/install.gif)

1. Unpack the ZIP. On Mac, double-click it. On Windows, right-click it and choose **Extract All**.
2. Type `chrome://extensions` in the address bar and press Enter.
3. Turn on **Developer mode** at the top right.
4. Press **Load unpacked** at the top left.
5. Select the `application-tracker` folder from the ZIP.

When the card shows up, it is installed. Do not delete or move the folder later.

<details>
<summary>Prefer the terminal or the console?</summary>

These commands unpack the files into a folder named `application-tracker` in your home folder. Then continue from step 2.

Mac (Terminal):

```bash
curl -fsSL https://raw.githubusercontent.com/boracomet/application-tracker-for-linkedin/main/install/install-mac.sh | bash
```

Windows (PowerShell):

```powershell
irm https://raw.githubusercontent.com/boracomet/application-tracker-for-linkedin/main/install/install-windows.ps1 | iex
```

To try it without installing, open your [Applied page](https://www.linkedin.com/jobs-tracker/?stage=applied), paste the contents of [`install/console.js`](install/console.js) into the developer console and press **Start** in the panel. The result downloads as an HTML file. This version has no labels on job posts and does not save results.

Code pasted into the console can access the LinkedIn account you are signed in to. Use only the file from this repository.

</details>

**Update:** Copy the contents of the new ZIP over the same folder, press the reload icon (↻) on the card on the extensions page and reload your LinkedIn tab. Your saved results stay as long as the folder does not move.

## Use

1. Sign in to LinkedIn, click the extension icon and press **Open the scanner**.
2. Choose a time range, press **Start** and keep the tab open until it is done.
3. The results open by themselves. Press **My results** to see them again later.

## What the statuses mean

| Status | Meaning |
| --- | --- |
| Resume downloaded | LinkedIn says your resume was downloaded. |
| Viewed | LinkedIn says your application was viewed. |
| Reposted without a view | The job was reposted after you applied and your application shows no view. |
| Not viewed | None of the above. |

## How it works

LinkedIn does not hand out the application list in one piece. The extension first tries a fast scan: it repeats the page’s own list request with the session you are signed in to. If that does not work, it reads the list from the screen, page by page. It never asks for your password and cannot see the recruiter’s side.

If something goes wrong, reload the extension and the LinkedIn tab. If the fast scan does not work, **Copy fast scan report** in the extension menu shows why. The report can contain the names of a few jobs and companies you applied to, so check it before you share it.

## Disclaimer

- This is an independent project. It is not affiliated with or endorsed by LinkedIn. The LinkedIn name and trademark belong to their owner.
- LinkedIn’s terms restrict automated tools. The risk of an account restriction is not zero, and you use the extension at your own risk. Avoid scanning the list over and over.
- If LinkedIn changes its pages, a scan can be incomplete or stop working. Complete results are not guaranteed.
- The results are not proof of anything about a company or a recruiter.
- Your data stays in your browser. It is not sent to the developers or to any other server.
- The companies, numbers and pages in the video and pictures are made up.

## Contributing

Bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The Inter Tight typeface is licensed under [OFL-1.1](fonts/OFL.txt).
