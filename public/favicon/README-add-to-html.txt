Copy all files in this folder to the root of your website, then paste this inside <head>:

<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#EA0E87">

For Angular: put the files in src/ (or src/assets and update the paths) and make sure
they are listed under "assets" in angular.json.
