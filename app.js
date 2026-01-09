const PAGE_SIZE = 50;

let rawData = [];
let filteredData = [];
let orgMap = new Map();
let currentPage = 1;
let modalHistory = [];

const ui = {
    grid: document.getElementById('grid'),
    status: document.getElementById('status'),
    search: document.getElementById('search'),
    prev: document.getElementById('prevBtn'),
    next: document.getElementById('nextBtn'),
    overlay: document.getElementById('overlay'),
    panel: document.getElementById('panel'),
    scroll: document.getElementById('container'),
    content: document.getElementById('content'),
    similarList: document.getElementById('similarList'),
    similar: document.getElementById('similar'),
    back: document.getElementById('backBtn')
};

const templates = {
    noResults() {
        return `<div class="py-12 text-center text-gray-400 font-mono text-xs">No matches found.</div>`;
    },

    tag(text) {
        return `<span class="inline-block border border-gray-200 text-gray-600 bg-gray-50/50 px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono whitespace-nowrap">${text}</span>`;
    },

    remainingCount(count) {
        return `<span class="text-[9px] text-gray-400 font-mono">+${count}</span>`;
    },

    gridRow(item, tagDisplay, remaining) {
        return `
        <div class="grid-layout py-2 border-b border-gray-50 hover:bg-gray-50 cursor-pointer group transition-colors duration-100" onclick="openModal('${item.id}')">
            <div class="pr-3 text-[11px] font-semibold text-gray-500 uppercase tracking-tight group-hover:text-gray-900 truncate font-mono">
                ${item.orgName}
            </div>
            <div class="pr-6">
                <div class="text-sm font-medium text-gray-900 leading-tight group-hover:text-blue-600 truncate">
                    ${item.title}
                </div>
            </div>
            <div class="pr-3 flex items-center gap-1.5 overflow-hidden h-7">
                ${tagDisplay}${remaining}
            </div>
        </div>`;
    },

    modalTag(text) {
        return `<span class="bg-gray-100 text-gray-700 px-2 py-1 rounded border border-gray-200">${text}</span>`;
    },

    similarProjectTag(text) {
        return `<span class="text-[9px] bg-white border border-gray-200 px-1 rounded text-gray-500">${text}</span>`;
    },

    similarProject(project) {
        const tags = project.tags.slice(0, 3).map(t => this.similarProjectTag(t)).join('');
        
        return `
            <div class="group border border-gray-100 rounded p-3 hover:border-gray-300 hover:shadow-sm cursor-pointer transition-all bg-gray-50" onclick="pushToModal('${project.id}')">
                <div class="flex justify-between items-start">
                    <h4 class="text-xs font-semibold text-gray-800 group-hover:text-blue-600 line-clamp-1">${project.title}</h4>
                    <span class="text-[9px] uppercase text-gray-400 font-mono whitespace-nowrap ml-2">${project.orgName}</span>
                </div>
                <div class="mt-1.5 flex gap-1 overflow-hidden">
                     ${tags}
                </div>
            </div>
        `;
    }
};

const dataService = {
    async fetchProjects() {
        const response = await fetch('projects.json');
        if (!response.ok) throw new Error('Failed to fetch projects!');
        return response.json();
    },

    async fetchOrganizations() {
        const response = await fetch('organizations.json');
        if (!response.ok) throw new Error('Failed to fetch organizations!');
        return response.json();
    },

    cleanTags(arr) {
        if (!arr) return [];
        return arr.flatMap(t => t.split(',').map(x => x.trim().toLowerCase())).filter(Boolean);
    },

    transformProject(project, org) {
        const tech = this.cleanTags(project.tech_tags);
        const topic = this.cleanTags(project.topic_tags);
        const allTags = [...tech, ...topic];
        
        const rawDesc = project.abstract_html || project.abstract_short || '';
        const fmtDesc = rawDesc.replace(/\n/g, '<br>');

        return {
            id: project.id,
            title: project.title,
            orgName: org ? org.name : project.organization_name,
            orgSlug: project.organization_slug,
            orgUrl: org ? org.website_url : '#',
            tags: allTags,
            html: fmtDesc,
            codeUrl: project.project_code_url,
            _search: (project.title + ' ' + (org?.name || '') + ' ' + allTags.join(' ')).toLowerCase()
        };
    }
};

const searchService = {
    filter(data, searchValue) {
        if (!searchValue) return data;

        const terms = searchValue.split(/\s+/);
        
        return data.map(p => {
            let score = 0;
            terms.forEach(term => {
                if (p.title.toLowerCase().includes(term)) score += 10;
                else if (p.orgName.toLowerCase().includes(term)) score += 5;
                else if (p.tags.some(t => t.includes(term))) score += 3;
            });
            return { p, score };
        })
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(x => x.p);
    },

    getKeywords(text) {
        return text.toLowerCase().split(/\W+/).filter(w => w.length > 3);
    },

    findSimilar(current, allData) {
        const currentKeywords = this.getKeywords(current.title);
        
        const scores = allData.map(p => {
            if (p.id === current.id) return { p, score: -1 };
            
            let score = 0;
            
            const intersection = p.tags.filter(t => current.tags.includes(t));
            score += (intersection.length * 4);
            
            const pKeywords = this.getKeywords(p.title);
            const wordMatches = pKeywords.filter(w => currentKeywords.includes(w));
            score += (wordMatches.length * 2);
            
            if (p.orgSlug === current.orgSlug) score += 1;
            
            return { p, score };
        });
        
        return scores
            .filter(x => x.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, 3)
            .map(x => x.p);
    }
};

const pagination = {
    getPageInfo(data) {
        const total = data.length;
        const maxPage = Math.ceil(total / PAGE_SIZE) || 1;
        
        if (currentPage > maxPage) currentPage = maxPage;
        if (currentPage < 1) currentPage = 1;

        return { currentPage, maxPage, total };
    },

    getPageData(data) {
        const start = (currentPage - 1) * PAGE_SIZE;
        return data.slice(start, start + PAGE_SIZE);
    },

    navigate(direction) {
        currentPage += direction;
        gridRenderer.render();
    }
};

const gridRenderer = {
    render() {
        const { currentPage: page, maxPage, total } = pagination.getPageInfo(filteredData);
        
        this.updateStatus(page, maxPage, total);
        this.updateButtons(page, maxPage);
        this.renderGrid(pagination.getPageData(filteredData));
        
        ui.scroll.scrollTop = 0;
    },

    updateStatus(page, maxPage, total) {
        ui.status.textContent = `${page}/${maxPage} • ${total} PROJECTS`;
    },

    updateButtons(page, maxPage) {
        ui.prev.disabled = page === 1;
        ui.next.disabled = page >= maxPage;
    },

    renderGrid(data) {
        if (data.length === 0) {
            ui.grid.innerHTML = templates.noResults();
            return;
        }

        const VISIBLE_TAGS = 6;
        
        const rows = data.map(item => {
            const tagDisplay = item.tags
                .slice(0, VISIBLE_TAGS)
                .map(t => templates.tag(t))
                .join('');
            
            const remaining = item.tags.length > VISIBLE_TAGS 
                ? templates.remainingCount(item.tags.length - VISIBLE_TAGS)
                : '';

            return templates.gridRow(item, tagDisplay, remaining);
        });

        ui.grid.innerHTML = rows.join('');
    }
};

const modalRenderer = {
    open(id) {
        modalHistory = [id];
        this.renderContent(id);
        ui.overlay.classList.remove('hidden');
        setTimeout(() => ui.panel.classList.remove('translate-x-full'), 10);
    },

    push(id) {
        modalHistory.push(id);
        this.renderContent(id);
    },

    back() {
        if (modalHistory.length > 1) {
            modalHistory.pop();
            const prevId = modalHistory[modalHistory.length - 1];
            this.renderContent(prevId);
        } else {
            this.close();
        }
    },

    close() {
        ui.panel.classList.add('translate-x-full');
        setTimeout(() => ui.overlay.classList.add('hidden'), 300);
    },

    renderContent(id) {
        const item = rawData.find(x => x.id === id);
        if (!item) return;

        ui.content.scrollTop = 0;

        this.renderHeader(item);
        this.renderTags(item.tags);
        this.renderSimilar(item);
        this.renderFooter(item);
    },

    renderHeader(item) {
        document.getElementById('title').textContent = item.title;
        document.getElementById('org').textContent = item.orgName;
        document.getElementById('html').innerHTML = item.html;
    },

    renderTags(tags) {
        const tagHtml = tags.map(t => templates.modalTag(t)).join('');
        document.getElementById('tags').innerHTML = tagHtml;
    },

    renderSimilar(item) {
        const similar = searchService.findSimilar(item, rawData);
        
        if (similar.length > 0) {
            ui.similar.classList.remove('hidden');
            const similarHtml = similar.map(s => templates.similarProject(s)).join('');
            ui.similarList.innerHTML = similarHtml;
        } else {
            ui.similar.classList.add('hidden');
        }
    },

    renderFooter(item) {
        document.getElementById('orgLink').href = item.orgUrl;
        document.getElementById('codeLink').href = item.codeUrl;
    }
};

const eventHandlers = {
    init() {
        this.bindSearch();
        this.bindNavigation();
        this.bindModal();
        this.bindKeyboard();
    },

    bindSearch() {
        ui.search.addEventListener('input', (e) => {
            const val = e.target.value.toLowerCase().trim();
            currentPage = 1;
            filteredData = val ? searchService.filter(rawData, val) : rawData;
            gridRenderer.render();
        });
    },

    bindNavigation() {
        ui.prev.addEventListener('click', () => pagination.navigate(-1));
        ui.next.addEventListener('click', () => pagination.navigate(1));
    },

    bindModal() {
        ui.back.addEventListener('click', () => modalRenderer.back());
        ui.overlay.addEventListener('click', (e) => {
            if (e.target === ui.overlay || e.target.classList.contains('backdrop-blur-[2px]')) {
                modalRenderer.close();
            }
        });
    },

    bindKeyboard() {
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') modalRenderer.close();
            if (e.target.tagName !== 'INPUT') {
                if (e.key === 'ArrowLeft') pagination.navigate(-1);
                if (e.key === 'ArrowRight') pagination.navigate(1);
            }
        });
    }
};

async function init() {
    try {
        const [projects, orgs] = await Promise.all([
            dataService.fetchProjects(),
            dataService.fetchOrganizations()
        ]);
        
        orgs.forEach(o => orgMap.set(o.slug, o));

        rawData = projects.map(p => {
            const org = orgMap.get(p.organization_slug);
            return dataService.transformProject(p, org);
        });
        
        filteredData = rawData;
        gridRenderer.render();
        eventHandlers.init();
    } catch (err) {
        ui.status.textcontent = "Failed to load data!";
        ui.status.classList.add('text-red-500');
    }
}

window.openModal = (id) => modalRenderer.open(id);
window.pushToModal = (id) => modalRenderer.push(id);

init();
