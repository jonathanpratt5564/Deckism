//Fucnction to connect messages to match service
export function registerMatchActionHandler(socket, matchService) {
  socket.on("match:action", async (request, callback) => {
    try {
      const result = await matchService.processPlayerAction(socket.user.id, request);
      if (typeof callback === "function") callback(result);
    } catch (error) {
      if (typeof callback === "function") {
        callback({
          ok: false,
          requestId: request?.requestId ?? "",
          error: error.message || "Could not process the match action.",
        });
      }
    }
  });
}
