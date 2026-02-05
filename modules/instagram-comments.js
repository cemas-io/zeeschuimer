zeeschuimer.register_module(
    'Instagram (comments)',
    'instagram.com',
    function (response, origin_url, document_url) {
        const origin_url_obj = new URL(origin_url);
        const origin_domain = origin_url_obj.hostname.replace(/^www\./, '');
        const origin_path_parts = origin_url_obj.pathname.replace(/^\/|\/$/g, '').split('/');
        const document_url_obj = new URL(document_url);
        const document_path_parts = document_url_obj.pathname.replace(/^\/|\/$/g, '').split('/');

        if (!['instagram.com'].includes(origin_domain)) {
            return [];
        }

        if (origin_path_parts.includes('p')) {
            // Media API queries in form of /api/v1/media/…
            // Used in Single Page App (SPA)
            if (document_path_parts[0] == 'api' && document_path_parts.includes('comments')) {
                const data = JSON.parse(response);
                let comments_key;

                if ('comments' in data) {
                    comments_key = 'comments';
                } else if ('child_comments' in data) {
                    comments_key = 'child_comments';
                }

                if (comments_key) {
                    return data[comments_key].filter(function (item) {
                        // simple heuristic to identify comment objects
                        return typeof item === 'object' && 'pk' in item;
                    }).map(item => {
                        item['id'] = item['pk']; // no 'id' field by default
                        return item;
                    });
                }
            }
            // GraphQL queries to /graphql/query (or embedded into HMTL)
            // Used when post pages are loaded directly
            else {
                let data;

                // Initial comment data is embedded into HTML as JSON
                if (document_url_obj.pathname == origin_url_obj.pathname) {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString(response, 'text/html');
                    const scripts = doc.querySelectorAll('script[type="application/json"]');

                    for (const script of scripts) {
                        const text = script.textContent;

                        if (text.search('xdt_api__v1__media__media_id__comments__connection') != -1) {
                            const obj = JSON.parse(text);

                            // Credits: https://stackoverflow.com/a/70129805/1532986
                            const findByKey = (obj, kee) => {
                                if (kee in obj) return obj[kee];

                                for(n of Object.values(obj).filter(Boolean).filter(v => typeof v === 'object')) {
                                    let found = findByKey(n, kee);
                                    if (found) return found;
                                }
                            };

                            data = findByKey(obj, 'xdt_api__v1__media__media_id__comments__connection');
                        }
                    }
                }
                // Comments loaded via XHR (continuous scroll and expanded replies)
                else if (document_url_obj.pathname == '/graphql/query') {
                    let query = JSON.parse(response);

                    if ('data' in query && query.data) {
                        if ('xdt_api__v1__media__media_id__comments__connection' in query.data) {
                            data = query.data.xdt_api__v1__media__media_id__comments__connection;
                        } else if ('xdt_api__v1__media__media_id__comments__parent_comment_id__child_comments__connection' in query.data) {
                            data = query.data.xdt_api__v1__media__media_id__comments__parent_comment_id__child_comments__connection;
                        }
                    }
                }

                if (data && 'edges' in data) {
                    return data.edges
                        .filter(edge => 'node' in edge)
                        .map(edge => edge['node'])
                        .filter(function (item) {
                            // simple heuristic to identify comment objects
                            return typeof item === 'object' && 'pk' in item;
                        }).map(item => {
                            item['id'] = item['pk']; // no 'id' field by default
                            return item;
                        });
                }
            }
        }

        return [];
    },
    'instagram-comments'
);
