const API_KEY = "33fd6045";
const PAGE_SIZE = 10;
const container = document.getElementById("movie-container");
const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
const resultsInfo = document.getElementById("resultsInfo");
const pagination = document.getElementById("pagination");
const previousPageButton = document.getElementById("previousPage");
const nextPageButton = document.getElementById("nextPage");
const pageInfo = document.getElementById("pageInfo");

let currentMovies = [];
let currentSearchTerm = "Marvel";
let currentPage = 1;
let totalResults = 0;
let nextApiPage = 1;
let apiPagesExhausted = false;
let apiError = "";
let posterBuffer = [];
let displayPages = [];
let isLoading = false;
let latestRequest = 0;

function posterLoads(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth > 0);
    image.onerror = () => resolve(false);
    image.src = url;
  });
}

async function fetchNextApiPage(requestId) {
  const page = nextApiPage;
  const response = await fetch(
    `https://www.omdbapi.com/?apikey=${API_KEY}&s=${encodeURIComponent(currentSearchTerm)}&page=${page}`,
  );
  if (!response.ok) {
    throw new Error(`Movie search failed (${response.status})`);
  }

  const data = await response.json();
  if (requestId !== latestRequest) return;

  if (data.Response === "False") {
    apiError = data.Error;
    apiPagesExhausted = true;
    return;
  }

  const movies = (data.Search || []).filter(
    (movie) => movie.Poster && movie.Poster !== "N/A",
  );
  const posterChecks = await Promise.all(
    movies.map(async (movie) =>
      (await posterLoads(movie.Poster)) ? movie : null,
    ),
  );
  if (requestId !== latestRequest) return;

  totalResults = Number(data.totalResults);
  const lastApiPage = Math.min(100, Math.ceil(totalResults / PAGE_SIZE));
  apiPagesExhausted = page >= lastApiPage || !data.Search.length;
  nextApiPage = page + 1;
  posterBuffer.push(...posterChecks.filter((movie) => movie !== null));
}

async function loadDisplayPage(page) {
  const requestId = latestRequest;
  let pageMovies = [];
  isLoading = true;
  updatePagination();

  try {
    while (
      displayPages.length < page &&
      (!apiPagesExhausted || posterBuffer.length > 0)
    ) {
      pageMovies = [];

      while (pageMovies.length < PAGE_SIZE) {
        if (posterBuffer.length > 0) {
          pageMovies.push(posterBuffer.shift());
        } else if (apiPagesExhausted) {
          break;
        } else {
          await fetchNextApiPage(requestId);
          if (requestId !== latestRequest) return;
        }
      }

      if (pageMovies.length > 0) {
        displayPages.push(pageMovies);
      } else {
        break;
      }
    }

    if (requestId !== latestRequest) return;

    const movies = displayPages[page - 1];
    if (!movies) {
      if (displayPages.length === 0) {
        container.textContent =
          apiError || "No movies with posters found for this search.";
        resultsInfo.textContent = `No poster-ready movies found for "${currentSearchTerm}" (${totalResults} search results checked).`;
      }
      return;
    }

    currentPage = page;
    currentMovies = movies;
    renderMovies();
    resultsInfo.textContent = `Showing ${movies.length} movies of ${totalResults}`;
  } catch (error) {
    if (requestId !== latestRequest) return;
    posterBuffer.unshift(...pageMovies);
    console.error("Failed to fetch movies:", error);
    resultsInfo.textContent = "Unable to load movies. Please try again.";
    if (displayPages.length === 0) {
      container.textContent = "Unable to load movies. Please try again.";
    }
  } finally {
    if (requestId === latestRequest) {
      isLoading = false;
      updatePagination();
    }
  }
}

function updatePagination() {
  const hasNextPage =
    displayPages.length > currentPage ||
    posterBuffer.length > 0 ||
    !apiPagesExhausted;
  const hasMultiplePages = displayPages.length > 1 || hasNextPage;

  pagination.hidden = !hasMultiplePages;
  previousPageButton.disabled = isLoading || currentPage <= 1;
  nextPageButton.disabled = isLoading || !hasNextPage;
  pageInfo.textContent =
    apiPagesExhausted && posterBuffer.length === 0
      ? `Page ${currentPage} of ${displayPages.length}`
      : `Page ${currentPage}`;
}

function renderMovies() {
  const sortedMovies = [...currentMovies];

  if (sortSelect.value === "a-z") {
    sortedMovies.sort((a, b) => a.Title.localeCompare(b.Title));
  } else if (sortSelect.value === "z-a") {
    sortedMovies.sort((a, b) => b.Title.localeCompare(a.Title));
  } else if (sortSelect.value === "newest") {
    sortedMovies.sort((a, b) => parseInt(b.Year) - parseInt(a.Year));
  } else if (sortSelect.value === "oldest") {
    sortedMovies.sort((a, b) => parseInt(a.Year) - parseInt(b.Year));
  }

  container.innerHTML = sortedMovies
    .map(
      (movie) => `
        <article class="movie-card" data-id="${movie.imdbID}">
          <a
            class="movie-card__poster-link"
            href="https://www.imdb.com/title/${movie.imdbID}/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View ${movie.Title} on IMDb (opens in a new tab)"
          >
            <img class="movie-card__img" src="${movie.Poster}" alt="${movie.Title} poster" />
          </a>
          <h2 class="movie-card__title">${movie.Title}</h2>
          <p class="movie-card__year">${movie.Year}</p>
        </article>
      `,
    )
    .join("");

  container.querySelectorAll(".movie-card__img").forEach((image) => {
    image.addEventListener(
      "error",
      () => {
        image.closest(".movie-card").remove();
        if (!container.querySelector(".movie-card")) {
          container.textContent = "No movies with posters found on this page.";
        }
      },
      { once: true },
    );
  });
}

function startSearch(searchTerm) {
  currentSearchTerm = searchTerm;
  currentPage = 1;
  totalResults = 0;
  nextApiPage = 1;
  apiPagesExhausted = false;
  apiError = "";
  posterBuffer = [];
  displayPages = [];
  currentMovies = [];
  latestRequest += 1;
  container.textContent = "Loading movies...";
  resultsInfo.textContent = `Searching for "${searchTerm}"...`;
  loadDisplayPage(1);
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const searchTerm = searchInput.value.trim();

  if (searchTerm) {
    startSearch(searchTerm);
  }
});

sortSelect.addEventListener("change", renderMovies);
previousPageButton.addEventListener("click", () => {
  if (!isLoading && currentPage > 1) {
    loadDisplayPage(currentPage - 1);
  }
});
nextPageButton.addEventListener("click", () => {
  if (!isLoading) {
    loadDisplayPage(currentPage + 1);
  }
});

startSearch(currentSearchTerm);
