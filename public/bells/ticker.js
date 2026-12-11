// The bell screen's clock. It runs in a worker because a browser slows a
// page's own timers right down while another tab or window is in front.
setInterval(() => postMessage(0), 250)
