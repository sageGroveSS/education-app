(function () {
  function getErrorMessage(responseText) {
    if (responseText.includes("You are about to visit")) {
      return "App proxy returned an ngrok warning page. Restart with shopify app dev without --tunnel-url, or use a paid ngrok domain.";
    }

    if (responseText.trim().startsWith("<")) {
      return "App proxy returned HTML instead of JSON. Check that write_app_proxy scope is granted and shopify app dev is running.";
    }

    return responseText.slice(0, 200);
  }

  function initBlock(block) {
    const input = block.querySelector(".education-api-block__input");
    const button = block.querySelector(".education-api-block__button");
    const resultEl = block.querySelector("[data-result]");
    const errorEl = block.querySelector("[data-error]");
    const proxyUrl = block.dataset.proxyUrl;
    const productId = block.dataset.productId;

    if (!input || !button || !resultEl || !errorEl || !proxyUrl) {
      return;
    }

    const defaultButtonLabel = button.textContent;

    button.addEventListener("click", async function () {
      const inputValue = input.value.trim();

      resultEl.hidden = true;
      errorEl.hidden = true;
      button.disabled = true;
      button.textContent = "Loading...";

      try {
        const params = new URLSearchParams({
          input: inputValue,
          product_id: productId || "",
        });

        const response = await fetch(`${proxyUrl}?${params.toString()}`, {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
          credentials: "same-origin",
        });

        const responseText = await response.text();
        const contentType = response.headers.get("content-type") || "";

        if (!response.ok) {
          throw new Error(
            `Request failed with status ${response.status}: ${getErrorMessage(responseText)}`,
          );
        }

        if (!contentType.includes("application/json")) {
          throw new Error(getErrorMessage(responseText));
        }

        const data = JSON.parse(responseText);
        resultEl.textContent = data.message || JSON.stringify(data);
        resultEl.hidden = false;
      } catch (error) {
        errorEl.textContent =
          error instanceof Error ? error.message : "Something went wrong";
        errorEl.hidden = false;
      } finally {
        button.disabled = false;
        button.textContent = defaultButtonLabel;
      }
    });
  }

  document
    .querySelectorAll("[data-education-api-block]")
    .forEach(initBlock);
})();
